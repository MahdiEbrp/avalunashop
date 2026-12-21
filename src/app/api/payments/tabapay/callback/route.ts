import { isTomanAmount, tomanToRial } from '@/lib/money'
import {
   completePendingOrder,
   releasePendingOrder,
} from '@/lib/payments/order-lifecycle'
import { sendPaidOrderNotification } from '@/lib/payments/paid-notification'
import { verifyTabapayPayment } from '@/lib/payments/tabapay'
import prisma from '@/lib/prisma'
import { resolveSiteUrl } from '@/lib/site-url'
import { NextResponse } from 'next/server'

const ORDER_ID = 'orderId' as const
const PAID = 'Paid' as const
const TABAPAY_CALLBACK_RECHECK_2 = '[TABAPAY_CALLBACK_RECHECK]' as const
const TOKEN = 'token' as const
const LIMIT_128 = 128
const FAILED = 'failed' as const
const SUCCESS = 'success' as const
const PROCESSING = 'Processing' as const
const PENDING = 'pending' as const
const PAYMENT_STATE_CONFLICT_2 = 'PAYMENT_STATE_CONFLICT' as const
const TABAPAY_CALLBACK_2 = '[TABAPAY_CALLBACK]' as const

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

async function isSettledPayment(paymentId: string, orderId: string) {
   try {
      const current = await prisma.payment.findUnique({
         where: { id: paymentId },
         select: { orderId: true, status: true, isSuccessful: true },
      })
      return (
         current?.orderId === orderId &&
         current.status === PAID &&
         current.isSuccessful
      )
   } catch (readError) {
      console.error(TABAPAY_CALLBACK_RECHECK_2, readError)
      return false
   }
}

export async function GET(request: Request) {
   const url = new URL(request.url)
   const token = url.searchParams.get(TOKEN)
   let pendingOrderId: string | undefined
   let pendingPaymentId: string | undefined

   if (!token || token.length > LIMIT_128) {
      return checkoutRedirect(FAILED)
   }

   try {
      const payment = await prisma.payment.findUnique({
         where: { refId: token },
         include: { order: true },
      })

      if (!payment) return checkoutRedirect(FAILED)
      pendingOrderId = payment.orderId
      pendingPaymentId = payment.id
      if (payment.status === PAID && payment.isSuccessful) {
         return checkoutRedirect(SUCCESS, payment.orderId)
      }
      if (payment.status !== PROCESSING) {
         return checkoutRedirect(FAILED, payment.orderId)
      }

      /* An unrepresentable amount cannot be verified against the gateway, and
         guessing would risk confirming the wrong payment. Treat it like any
         other unknown provider outcome. */
      if (!isTomanAmount(payment.payable)) {
         return checkoutRedirect(PENDING, payment.orderId)
      }
      const amountRial = tomanToRial(payment.payable)
      const verified = await verifyTabapayPayment({ token, amountRial })

      if (!verified) {
         await releasePendingOrder(payment.orderId, payment.id)
         return checkoutRedirect(FAILED, payment.orderId)
      }

      const settled = await completePendingOrder(payment.orderId, payment.id)

      /* Only the request that actually moved the order out of
         `PendingPayment` sends the confirmation: a provider retry would
         otherwise notify the customer twice. A notification failure is logged
         but must not turn a captured payment into an error page. */
      if (settled) {
         await sendPaidOrderNotification(payment.orderId)
      }

      return checkoutRedirect(SUCCESS, payment.orderId)
   } catch (error) {
      if (
         error instanceof Error &&
         error.message === PAYMENT_STATE_CONFLICT_2 &&
         pendingPaymentId &&
         pendingOrderId &&
         (await isSettledPayment(pendingPaymentId, pendingOrderId))
      ) {
         return checkoutRedirect(SUCCESS, pendingOrderId)
      }
      console.error(TABAPAY_CALLBACK_2, error)
      // Unknown provider outcomes are never treated as payment failure.
      return checkoutRedirect(PENDING, pendingOrderId)
   }
}
