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
const FAILED_STATUS = 'Failed' as const
const TABAPAY_CAPTURED_CANCELLED_2 =
   '[TABAPAY_CAPTURED_FOR_CANCELLED_ORDER]' as const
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

/** `Processing` settles normally; `Failed` may still hold captured money. */
function isVerifiablePaymentStatus(status: string) {
   return status === PROCESSING || status === FAILED_STATUS
}

/**
 * The order was already cancelled (expiry sweep, admin cancel, a
 * definitive-failure release) and its stock restored, yet the customer may
 * still have paid through a URL issued earlier. Never drop captured money
 * on the floor: a verified payment is recorded as paid evidence for manual
 * refund/reconciliation and the customer is told it is pending — not
 * success (nothing will be fulfilled) and not failure (they were charged).
 */
async function settleFailedPayment(
   payment: { id: string; orderId: string },
   verified: boolean
) {
   if (!verified) return checkoutRedirect(FAILED, payment.orderId)
   await prisma.payment.updateMany({
      where: {
         id: payment.id,
         orderId: payment.orderId,
         status: FAILED_STATUS,
      },
      data: { status: PAID, isSuccessful: true },
   })
   console.error(TABAPAY_CAPTURED_CANCELLED_2, {
      orderId: payment.orderId,
      paymentId: payment.id,
   })
   return checkoutRedirect(PENDING, payment.orderId)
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
      if (!isVerifiablePaymentStatus(payment.status)) {
         return checkoutRedirect(FAILED, payment.orderId)
      }

      /* An unrepresentable amount cannot be verified against the gateway, and
         guessing would risk confirming the wrong payment. Treat it like any
         other unknown provider outcome. A `Failed` row never carried a
         verifiable amount to the gateway, so it stays a plain failure. */
      if (!isTomanAmount(payment.payable)) {
         return checkoutRedirect(
            payment.status === FAILED_STATUS ? FAILED : PENDING,
            payment.orderId
         )
      }
      const amountRial = tomanToRial(payment.payable)
      const verified = await verifyTabapayPayment({ token, amountRial })

      if (payment.status === FAILED_STATUS)
         return await settleFailedPayment(payment, verified)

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
