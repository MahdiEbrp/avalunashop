import { Prisma } from '@/generated/prisma/client'
import {
   ORDER_ACTOR_LABELS,
   ORDER_EVENT_NOTES,
   orderEventDedupe,
   recordOrderEvent,
} from '@/lib/order-events'
import prisma from '@/lib/prisma'

/**
 * How long a `PendingPayment` order may sit before the sweep releases its
 * stock/coupon reservation. Payment initiation refuses to mint a *new*
 * gateway token for an order older than this, so a working payment URL is
 * never handed out for an order the sweep is about to cancel.
 */
export const DEFAULT_PENDING_ORDER_EXPIRY_MINUTES = 30

/** Local placeholder refId of a payment row that never reached the gateway. */
export const PENDING_PAYMENT_REF_PREFIX = 'pending:'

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

export interface ReleasePendingOrderOptions {
   /**
    * Refuse to release when a payment already holds a real gateway token.
    * Timer/config-driven releases (the expiry sweep, a rejected initiation)
    * must use this: cancelling under a live token restores stock that may
    * already be paid for. Definitive gateway verdicts (callback/verify
    * answered "not paid") leave it off — there the token is known dead.
    */
   onlyIfNoGatewayToken?: boolean
}

export function releasePendingOrder(
   orderId: string,
   paymentId?: string,
   options: ReleasePendingOrderOptions = {}
) {
   return Promise.resolve(
      prisma.$transaction(async (tx) => {
         /* The same advisory lock payment initiation takes (reserve + the
            post-create claim), so "token stored" and "order cancelled" can
            never interleave: whichever transaction runs second sees the
            other's committed state and backs off. `$executeRaw` because
            `pg_advisory_xact_lock` returns `void`. */
         const releaseLockSql = Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${orderId}))`
         await tx.$executeRaw(releaseLockSql)

         const order = await tx.order.findUnique({
            where: { id: orderId },
            include: { orderItems: true },
         })

         if (!order || order.isPaid || order.status !== CONTRACT_PENDINGPAYMENT)
            return false

         if (options.onlyIfNoGatewayToken) {
            const tokenPayment = await tx.payment.findFirst({
               where: {
                  orderId,
                  status: CONTRACT_PROCESSING,
                  NOT: { refId: { startsWith: PENDING_PAYMENT_REF_PREFIX } },
               },
               select: { id: true },
            })
            if (tokenPayment) return false
         }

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
               where: {
                  id: paymentId,
                  orderId,
                  status: CONTRACT_PROCESSING,
                  /* Belt-and-braces under the lock: a guarded release may
                     only fail the local placeholder row. If a real token
                     landed anyway, matching nothing throws and the whole
                     cancellation (stock restore included) rolls back. */
                  ...(options.onlyIfNoGatewayToken
                     ? {
                          refId: {
                             startsWith: PENDING_PAYMENT_REF_PREFIX,
                          },
                       }
                     : {}),
               },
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
