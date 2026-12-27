import {
   ORDER_ACTOR_LABELS,
   ORDER_EVENT_NOTES,
   orderEventDedupe,
   recordOrderEvent,
} from '@/lib/order-events'
import prisma from '@/lib/prisma'

const CONTRACT_PENDINGPAYMENT = 'PendingPayment' as const
const CONTRACT_CANCELLED = 'Cancelled' as const
const CANCELLED_EVENT = 'cancelled' as const
const PAYMENT_PAID_EVENT = 'payment_paid' as const
const CONTRACT_PROCESSING = 'Processing' as const
const CONTRACT_FAILED = 'Failed' as const
const CODE_PAYMENT_STATE_CONFLICT = 'PAYMENT_STATE_CONFLICT' as const
const CONTRACT_PAID = 'Paid' as const
const CODE_ORDER_STATE_CONFLICT = 'ORDER_STATE_CONFLICT' as const

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

/** Restore reserved stock + coupon for a cancelled order (variant-aware). */
export async function restoreCancelledOrderStock(
   tx: Tx,
   order: {
      orderItems: {
         productId: string
         variantId: string | null
         count: number
      }[]
      discountCodeId: string | null
   }
) {
   for (const item of order.orderItems) {
      if (item.variantId) {
         /* Variant lines restore VARIANT stock (its source of truth).
               `updateMany`, not `update`: the variant may have been deleted
               since the order — history must not fail the release. */
         const restored = await tx.productVariant.updateMany({
            where: { id: item.variantId },
            data: { stock: { increment: item.count } },
         })
         if (restored.count === 1) {
            await tx.product.updateMany({
               where: { id: item.productId },
               data: { stock: { increment: item.count } },
            })
         }
         continue
      }
      await tx.product.update({
         where: { id: item.productId },
         data: { stock: { increment: item.count } },
      })
   }

   if (order.discountCodeId) {
      await tx.discountCode.update({
         where: { id: order.discountCodeId },
         data: { stock: { increment: 1 } },
      })
   }
}

export function releasePendingOrder(orderId: string, paymentId?: string) {
   return Promise.resolve(
      prisma.$transaction(async (tx) => {
         const order = await tx.order.findUnique({
            where: { id: orderId },
            include: { orderItems: true },
         })

         if (!order || order.isPaid || order.status !== CONTRACT_PENDINGPAYMENT)
            return false

         const cancelled = await tx.order.updateMany({
            where: {
               id: orderId,
               status: CONTRACT_PENDINGPAYMENT,
               isPaid: false,
            },
            data: { status: CONTRACT_CANCELLED },
         })
         if (cancelled.count !== 1) return false

         if (paymentId) {
            const payment = await tx.payment.updateMany({
               where: { id: paymentId, orderId, status: CONTRACT_PROCESSING },
               data: { status: CONTRACT_FAILED },
            })
            if (payment.count !== 1)
               throw new Error(CODE_PAYMENT_STATE_CONFLICT)
         }

         await restoreCancelledOrderStock(tx, order)

         await recordOrderEvent(tx, {
            orderId: order.id,
            orderNumber: order.number,
            customerId: order.userId,
            type: CANCELLED_EVENT,
            fromStatus: CONTRACT_PENDINGPAYMENT,
            toStatus: CONTRACT_CANCELLED,
            actorLabel: ORDER_ACTOR_LABELS.system,
            note: ORDER_EVENT_NOTES.paymentFailed,
            dedupeKey: orderEventDedupe.cancelled(order.id),
         })

         return true
      })
   )
}

export function completePendingOrder(orderId: string, paymentId: string) {
   return Promise.resolve(
      prisma.$transaction(async (tx) => {
         const paid = await tx.payment.updateMany({
            where: { id: paymentId, orderId, status: CONTRACT_PROCESSING },
            data: { status: CONTRACT_PAID, isSuccessful: true },
         })

         if (paid.count === 0) {
            const existing = await tx.payment.findUnique({
               where: { id: paymentId },
            })
            if (existing?.status === CONTRACT_PAID) return false
            throw new Error(CODE_PAYMENT_STATE_CONFLICT)
         }

         const completed = await tx.order.updateMany({
            where: {
               id: orderId,
               status: CONTRACT_PENDINGPAYMENT,
               isPaid: false,
            },
            data: { isPaid: true, status: CONTRACT_PROCESSING },
         })

         if (completed.count !== 1) throw new Error(CODE_ORDER_STATE_CONFLICT)

         const order = await tx.order.findUnique({
            where: { id: orderId },
            include: { orderItems: true },
         })
         if (order) {
            await recordOrderEvent(tx, {
               orderId: order.id,
               orderNumber: order.number,
               customerId: order.userId,
               type: PAYMENT_PAID_EVENT,
               fromStatus: CONTRACT_PENDINGPAYMENT,
               toStatus: CONTRACT_PROCESSING,
               actorLabel: ORDER_ACTOR_LABELS.gateway,
               note: ORDER_EVENT_NOTES.paymentPaid,
               dedupeKey: orderEventDedupe.paid(paymentId),
            })
            for (const item of order.orderItems) {
               /* `findFirst`, not the compound-unique `findUnique`: the cart
                  key now includes a nullable `variantId` and Prisma rejects
                  `null` in unique `where` clauses. `variantId: null` in a
                  filter maps to `IS NULL`, which is exactly the line key. */
               const cartLine = await tx.cartItem.findFirst({
                  where: {
                     cartId: order.userId,
                     productId: item.productId,
                     variantId: item.variantId ?? null,
                  },
                  select: { id: true, count: true },
               })
               if (!cartLine) continue
               await (cartLine.count > item.count
                  ? tx.cartItem.update({
                       where: { id: cartLine.id },
                       data: { count: { decrement: item.count } },
                    })
                  : tx.cartItem.delete({ where: { id: cartLine.id } }))
            }
         }

         return true
      })
   )
}
