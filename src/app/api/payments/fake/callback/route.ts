import { isTomanAmount, tomanToRial } from '@/lib/money'
import {
   completePendingOrder,
   releasePendingOrder,
} from '@/lib/payments/order-lifecycle'
import { sendPaidOrderNotification } from '@/lib/payments/paid-notification'
import prisma from '@/lib/prisma'
import { resolvePaymentAdapter } from '@/lib/providers/payment'
import { resolveSiteUrl } from '@/lib/site-url'
import { NextResponse } from 'next/server'

const ORDER_ID = 'orderId' as const
const TOKEN = 'token' as const
const OUTCOME = 'outcome' as const
const LIMIT_128 = 128
const FAILED = 'failed' as const
const FAKE = 'fake' as const
const PAID = 'Paid' as const
const SUCCESS = 'success' as const
const PROCESSING = 'Processing' as const
const PENDING = 'pending' as const
const FAKE_CALLBACK_2 = '[FAKE_CALLBACK]' as const
const PRODUCTION = 'production' as const

/**
 * The fake gateway's callback, mirroring TabaPay's.
 *
 * Kept as a separate route rather than branching inside the TabaPay one: that
 * route is written around the gateway's token semantics and its `POST` init is
 * the only place allowed to reserve. Here the reservation already exists, so all
 * this route does is decide — and the decision is deliberately made by the same
 * helpers the live callback uses, so the settlement path is genuinely exercised
 * rather than reimplemented for the test double.
 *
 * `outcome` is the customer's choice on the fake page. Anything other than
 * `success` releases the reservation; that is what a cancelled payment must do.
 */
function checkoutRedirect(
   result: 'success' | 'failed' | 'pending',
   orderId?: string
) {
   const formatCheckoutPaymentResult = () => {
      const formatted = `/checkout?payment=${result}` as const
      return formatted
   }
   const redirectUrl = new URL(formatCheckoutPaymentResult(), resolveSiteUrl())
   if (orderId) redirectUrl.searchParams.set(ORDER_ID, orderId)

   return NextResponse.redirect(redirectUrl, { status: 303 })
}

export async function GET(request: Request) {
   /* Defence in depth: `resolvePaymentAdapter` already refuses a fake row
      in production, but this route settles orders, so it says so itself
      rather than depending on a resolver two calls away. */
   if (process.env.NODE_ENV === PRODUCTION) return checkoutRedirect(FAILED)

   const url = new URL(request.url)
   const token = url.searchParams.get(TOKEN)
   const outcome = url.searchParams.get(OUTCOME)

   if (!token || token.length > LIMIT_128) return checkoutRedirect(FAILED)

   let pendingOrderId: string | undefined

   try {
      /* The fake must still be the active adapter: a page left open in a tab
         after an operator switched to the live gateway must not be able to
         settle an order. */
      const resolved = await resolvePaymentAdapter()
      if (resolved?.adapter.code !== FAKE) return checkoutRedirect(FAILED)

      const payment = await prisma.payment.findUnique({
         where: { refId: token },
         include: { order: true },
      })

      if (!payment) return checkoutRedirect(FAILED)
      pendingOrderId = payment.orderId

      if (payment.status === PAID && payment.isSuccessful) {
         return checkoutRedirect(SUCCESS, payment.orderId)
      }
      if (payment.status !== PROCESSING) {
         return checkoutRedirect(FAILED, payment.orderId)
      }

      if (!isTomanAmount(payment.payable)) {
         return checkoutRedirect(PENDING, payment.orderId)
      }

      const verified = await resolved.adapter.verify({
         token,
         amountRial: tomanToRial(payment.payable),
      })

      if (!verified || outcome !== SUCCESS) {
         await releasePendingOrder(payment.orderId, payment.id)

         return checkoutRedirect(FAILED, payment.orderId)
      }

      const settled = await completePendingOrder(payment.orderId, payment.id)

      /* Only the request that actually moved the order sends the confirmation,
         for the same reason the live callback guards it: a retry would notify
         the customer twice. */
      if (settled) {
         await sendPaidOrderNotification(payment.orderId)
      }

      return checkoutRedirect(SUCCESS, payment.orderId)
   } catch (error) {
      console.error(FAKE_CALLBACK_2, error)
      /* An unknown outcome is never treated as failure: releasing on a transient
         error would give away stock the customer may have paid for. */
      return checkoutRedirect(PENDING, pendingOrderId)
   }
}
