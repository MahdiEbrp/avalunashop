import type { Prisma } from '@/generated/prisma/client'
import { hasPermission } from '@/lib/permissions'

/**
 * The order lifecycle logger + in-app notification fanout.
 *
 * Every transition (checkout, gateway callback, COD, admin fulfilment,
 * cancellation, refund, reconciliation) records ONE immutable `OrderEvent`
 * through `recordOrderEvent`, inside the caller's transaction — the log can
 * never claim something the database rolled back, and a transition can never
 * commit without its log row.
 *
 * Fanout: the customer always hears about their own order; every active
 * staff account whose roles grant `orders:read` (owner, admin, seller,
 * sales, warehouse, support) hears about shop orders. A staff actor is not
 * notified about their own action. Catalogue-only staff get nothing, and a
 * customer never sees another customer's order.
 *
 * Idempotent: `dedupeKey` is unique on the event and on each notification,
 * so a replayed callback or retried request returns the existing event
 * instead of double-logging or double-notifying.
 */

export const ORDER_EVENT_TYPES = [
   'created',
   'payment_pending',
   'payment_paid',
   'payment_failed',
   'cod_confirmed',
   'processing',
   'shipped',
   'delivered',
   'cancelled',
   'refund_requested',
   'refund_approved',
   'refund_denied',
   'refunded',
   'return_processing',
   'return_completed',
   'tracking_updated',
   'note',
] as const

export type OrderEventType = (typeof ORDER_EVENT_TYPES)[number]

export const ORDER_EVENT_LABELS: Record<OrderEventType, string> = {
   created: 'سفارش ثبت شد',
   payment_pending: 'در انتظار پرداخت',
   payment_paid: 'پرداخت انجام شد',
   payment_failed: 'پرداخت ناموفق بود',
   cod_confirmed: 'پرداخت در محل تأیید شد',
   processing: 'سفارش در حال آماده‌سازی است',
   shipped: 'سفارش ارسال شد',
   delivered: 'سفارش تحویل داده شد',
   cancelled: 'سفارش لغو شد',
   refund_requested: 'درخواست بازگشت وجه ثبت شد',
   refund_approved: 'بازگشت وجه تأیید شد',
   refund_denied: 'درخواست بازگشت وجه رد شد',
   refunded: 'وجه به مشتری بازگشت',
   return_processing: 'مرجوعی در حال بررسی است',
   return_completed: 'مرجوعی کامل شد',
   tracking_updated: 'کد رهگیری به‌روز شد',
   note: 'یادداشت سفارش',
}

export const ORDER_EVENT_NOTES = {
   cod: 'پرداخت در محل؛ مبلغ هنگام تحویل پرداخت می‌شود.',
   awaitingPayment: 'سفارش ثبت شد و در انتظار پرداخت آنلاین است.',
   paymentFailed: 'پرداخت کامل نشد و سفارش لغو شد؛ موجودی آزاد شد.',
   paymentPaid: 'پرداخت آنلاین تأیید شد و سفارش در حال آماده‌سازی است.',
   codDelivered: 'تحویل شد و مبلغ پرداخت در محل دریافت شد.',
} as const

export const ORDER_ACTOR_LABELS = {
   customer: 'مشتری',
   system: 'سیستم',
   gateway: 'درگاه پرداخت',
   panel: 'پنل مدیریت',
} as const

export const orderEventDedupe = {
   created: (orderId: string) => `created:${orderId}`,
   cancelled: (orderId: string) => `cancelled:${orderId}`,
   paid: (paymentId: string) => `paid:${paymentId}`,
}

type Tx = Prisma.TransactionClient

export interface RecordOrderEventInput {
   orderId: string
   orderNumber: number
   customerId: string
   type: OrderEventType
   fromStatus?: string | null
   toStatus?: string | null
   actorId?: string | null
   actorLabel?: string | null
   note?: string | null
   metadata?: Record<string, unknown> | null
   /** Stable per logical transition, e.g. `paid:${paymentId}`. */
   dedupeKey: string
}

/** Staff accounts that may read orders — the notification audience. */
export async function orderStaffAudience(tx: Tx): Promise<string[]> {
   const staff = await tx.user.findMany({
      where: { isActive: true, isBanned: false, roles: { some: {} } },
      select: { id: true, roles: { select: { roleId: true } } },
   })
   return staff
      .filter((user) =>
         hasPermission(
            user.roles.map((role) => role.roleId),
            'orders',
            'read'
         )
      )
      .map((user) => user.id)
}

export async function recordOrderEvent(tx: Tx, input: RecordOrderEventInput) {
   const existing = await tx.orderEvent.findUnique({
      where: { dedupeKey: input.dedupeKey },
   })
   if (existing) return { event: existing, created: false, notified: 0 }

   const event = await tx.orderEvent.create({
      data: {
         orderId: input.orderId,
         type: input.type,
         fromStatus: input.fromStatus ?? null,
         toStatus: input.toStatus ?? null,
         actorId: input.actorId ?? null,
         actorLabel: input.actorLabel ?? null,
         note: input.note ?? null,
         metadata: (input.metadata ?? undefined) as never,
         dedupeKey: input.dedupeKey,
      },
   })

   const label = ORDER_EVENT_LABELS[input.type]
   const title = `${label} — سفارش ${input.orderNumber}`
   const content = input.note ? `${label}. ${input.note}` : label

   const staffIds = await orderStaffAudience(tx)
   const recipientEntries: [string, string][] = [
      [input.customerId, `/profile/orders/${input.orderId}`],
      ...staffIds
         /* A staff actor already knows what they just did. */
         .filter(
            (staffId) =>
               staffId !== input.actorId || staffId === input.customerId
         )
         .map((staffId): [string, string] => [
            staffId,
            `/admin/orders/${input.orderId}`,
         ]),
   ]
   const recipients = new Map(recipientEntries)

   let notified = 0
   for (const [userId, href] of recipients) {
      const result = await tx.notification.createMany({
         data: [
            {
               userId,
               title,
               content,
               href,
               orderId: input.orderId,
               eventId: event.id,
               dedupeKey: `${event.id}:${userId}`,
            },
         ],
         skipDuplicates: true,
      })
      notified += result.count
   }

   return { event, created: true, notified }
}
