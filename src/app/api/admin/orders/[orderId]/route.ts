import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { notifyOrderShipped } from '@/lib/notifications'
import {
   ORDER_ACTOR_LABELS,
   ORDER_EVENT_NOTES,
   recordOrderEvent,
} from '@/lib/order-events'
import {
   ORDER_STATUSES,
   canTransitionOrderStatus,
   isTerminalOrderStatus,
} from '@/lib/order-status'
import { isCodOrder } from '@/lib/payment-methods'
import { restoreCancelledOrderStock } from '@/lib/payments/order-lifecycle'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PERCENT_SCALE = 100
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const ORDERS = 'orders' as const
const READ = 'read' as const
const HTTP_NOT_FOUND_STATUS = 404
const ORDER_NOT_FOUND = 'ORDER NOT FOUND' as const
const ADMIN_ORDER_GET_2 = '[ADMIN_ORDER_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const HTTP_CONFLICT_STATUS = 409
const INVALID_ORDER_STATUS_TRANSITION =
   'INVALID ORDER STATUS TRANSITION' as const
const ORDER_NOT_PAID = 'ORDER NOT PAID' as const
const SHIPPED = 'Shipped' as const
const DELIVERED = 'Delivered' as const
const HTTP_BAD_REQUEST_STATUS = 400
const TRACKING_NUMBER_REQUIRED = 'TRACKING NUMBER REQUIRED' as const
const ADMIN_ORDER_SHIPPED_NOTIFY_2 = '[ADMIN_ORDER_SHIPPED_NOTIFY]' as const
const WRITE = 'write' as const
const ORDER_STATUS_CHANGE_2 = 'ORDER_STATUS_CHANGE' as const
const ORDER_2 = 'Order' as const
const ORDER_STATE_CONFLICT = 'ORDER STATE CONFLICT' as const
const ORDER_UPDATE_2 = 'ORDER_UPDATE' as const
const INVALID_ORDER = 'INVALID ORDER' as const
const ADMIN_ORDER_PATCH_2 = '[ADMIN_ORDER_PATCH]' as const

const orderPatch = z
   .object({
      status: z.enum(ORDER_STATUSES),
      cancelReason: z.string().trim().max(500).optional(),
      shippingTrackingNumber: z
         .string()
         .trim()
         .max(PERCENT_SCALE)
         .nullable()
         .transform((value) => (value === '' ? null : value)),
   })
   .partial()
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

type RouteContext = Readonly<{ params: Promise<{ orderId: string }> }>

export async function GET(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, ORDERS, READ))) return forbidden()

   const { orderId } = await params

   try {
      const order = await prisma.order.findUnique({
         where: { id: orderId },
         include: {
            orderItems: { include: { product: true } },
            payments: true,
            refund: true,
            user: {
               select: { id: true, name: true, email: true, phone: true },
            },
         },
      })

      if (!order)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, ORDER_NOT_FOUND)

      return NextResponse.json(order)
   } catch (error) {
      console.error(ADMIN_ORDER_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

type OrderFulfilmentPatch = z.infer<typeof orderPatch>

interface ExistingOrderState {
   status: string
   isPaid: boolean
   paymentMethodName: string | null
   shippingTrackingNumber: string | null
}

function validateOrderFulfilmentPatch(
   existing: ExistingOrderState,
   data: OrderFulfilmentPatch
): NextResponse | null {
   if (data.status && data.status !== existing.status) {
      if (!canTransitionOrderStatus(existing.status, data.status)) {
         return getErrorResponse(
            HTTP_CONFLICT_STATUS,
            INVALID_ORDER_STATUS_TRANSITION
         )
      }

      /* Payment state is written only by the verified gateway lifecycle —
         except پرداخت در محل, which is confirmed unpaid by design and is
         settled in cash when the parcel is delivered. */
      if (!existing.isPaid && !isCodOrder(existing)) {
         return getErrorResponse(HTTP_CONFLICT_STATUS, ORDER_NOT_PAID)
      }
   }

   /* Terminal orders are closed records: their tracking number is history,
      not an editable field. */
   if (
      isTerminalOrderStatus(existing.status) &&
      data.shippingTrackingNumber !== undefined &&
      data.shippingTrackingNumber !== existing.shippingTrackingNumber
   ) {
      return getErrorResponse(HTTP_CONFLICT_STATUS, 'ORDER_CLOSED')
   }

   const targetStatus = data.status ?? existing.status
   const trackingNumber =
      data.shippingTrackingNumber === undefined
         ? existing.shippingTrackingNumber
         : data.shippingTrackingNumber
   if (
      (targetStatus === SHIPPED || targetStatus === DELIVERED) &&
      !trackingNumber
   ) {
      return getErrorResponse(HTTP_BAD_REQUEST_STATUS, TRACKING_NUMBER_REQUIRED)
   }

   return null
}

/**
 * Tell the customer their parcel is on its way.
 *
 * The email is a courtesy, not part of the state change: the transition is
 * already committed by the time this runs, and a mail failure must never turn a
 * successful fulfilment into an error the operator has to retry (the status is
 * no longer `Processing`, so a retry would be rejected for the wrong reason).
 */
async function sendShippingNotification(orderId: string) {
   try {
      const order = await prisma.order.findUnique({
         where: { id: orderId },
         select: {
            number: true,
            shippingTrackingNumber: true,
            user: { select: { email: true } },
         },
      })
      if (!order) return

      await notifyOrderShipped({
         email: order.user.email,
         orderNumber: order.number,
         trackingNumber: order.shippingTrackingNumber,
         context: { orderId, orderNumber: order.number },
      })
   } catch (error) {
      console.error(ADMIN_ORDER_SHIPPED_NOTIFY_2, error)
   }
}

async function cancelOrderByAdmin(
   adminId: string,
   adminRoles: readonly string[],
   orderId: string,
   existing: ExistingOrderState & { number: number; userId: string },
   cancelReason: string | undefined
): Promise<NextResponse> {
   /* Admin cancellation: unpaid / COD orders in PendingPayment or
      Processing. Paid orders go through the refund flow instead. */
   const cancellable =
      (existing.status === 'PendingPayment' ||
         existing.status === 'Processing') &&
      !existing.isPaid
   if (!cancellable)
      return getErrorResponse(
         HTTP_CONFLICT_STATUS,
         existing.isPaid
            ? 'ORDER PAID USE REFUND'
            : INVALID_ORDER_STATUS_TRANSITION
      )
   const applied = await prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
         where: {
            id: orderId,
            status: existing.status as 'Processing',
            isPaid: false,
         },
         data: { status: 'Cancelled' },
      })
      if (result.count !== 1) return false
      const full = await tx.order.findUnique({
         where: { id: orderId },
         include: { orderItems: true },
      })
      if (full) await restoreCancelledOrderStock(tx, full)
      await tx.payment.updateMany({
         where: { orderId, status: 'Processing' },
         data: { status: 'Failed' },
      })
      await recordAudit(tx, {
         actorId: adminId,
         actorRole: auditActorRole(adminRoles),
         action: ORDER_STATUS_CHANGE_2,
         entityType: ORDER_2,
         entityId: orderId,
         changes: {
            status: { from: existing.status, to: 'Cancelled' },
            ...(cancelReason
               ? { cancelReason: { from: null, to: cancelReason } }
               : {}),
         },
      })
      await recordOrderEvent(tx, {
         orderId,
         orderNumber: existing.number,
         customerId: existing.userId,
         type: 'cancelled',
         fromStatus: existing.status,
         toStatus: 'Cancelled',
         actorId: adminId,
         actorLabel: ORDER_ACTOR_LABELS.panel,
         note: cancelReason
            ? `سفارش توسط فروشگاه لغو شد. دلیل: ${cancelReason}`
            : 'سفارش توسط فروشگاه لغو شد؛ موجودی آزاد شد.',
         dedupeKey: `cancelled:${orderId}`,
      })
      return true
   })
   if (!applied)
      return getErrorResponse(HTTP_CONFLICT_STATUS, ORDER_STATE_CONFLICT)
   const order = await prisma.order.findUnique({ where: { id: orderId } })
   return NextResponse.json(order)
}

async function PATCHImpl(req: Request, { params }: RouteContext) {
   const admin = await requirePermission(req, ORDERS, WRITE)
   if (!admin) return forbidden()

   const { orderId } = await params

   try {
      const data = orderPatch.parse(await req.json())
      const existing = await prisma.order.findUnique({
         where: { id: orderId },
         select: {
            id: true,
            number: true,
            userId: true,
            status: true,
            isPaid: true,
            paymentMethodName: true,
            shippingTrackingNumber: true,
         },
      })

      if (!existing)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, ORDER_NOT_FOUND)

      if (data.status === 'Cancelled' && existing.status !== 'Cancelled')
         return await cancelOrderByAdmin(
            admin.id,
            admin.roles,
            orderId,
            existing,
            data.cancelReason
         )

      const validationError = validateOrderFulfilmentPatch(existing, data)
      if (validationError) return validationError

      if (data.status && data.status !== existing.status) {
         /* Compare-and-set prevents two admins from advancing the same order
            from a stale page at the same time. The audit entry is inside the
            same transaction, so a status change cannot commit without one —
            and a lost race (count 0) rolls the entry back with it. */
         const applied = await prisma.$transaction(async (tx) => {
            const result = await tx.order.updateMany({
               where: {
                  id: orderId,
                  status: existing.status,
                  isPaid: existing.isPaid,
                  shippingTrackingNumber: existing.shippingTrackingNumber,
               },
               data: {
                  status: data.status,
                  ...(data.shippingTrackingNumber === undefined
                     ? {}
                     : { shippingTrackingNumber: data.shippingTrackingNumber }),
                  ...(data.status === DELIVERED
                     ? {
                          isCompleted: true,
                          /* COD cash changes hands at the door: recording
                             delivery is what marks the order paid. */
                          ...(isCodOrder(existing) ? { isPaid: true } : {}),
                       }
                     : {}),
               },
            })

            /* A lost compare-and-set changes nothing, so nothing is recorded
               and the caller answers 409 from the false return. */
            if (result.count !== 1) return false

            await recordAudit(tx, {
               actorId: admin.id,
               actorRole: auditActorRole(admin.roles),
               action: ORDER_STATUS_CHANGE_2,
               entityType: ORDER_2,
               entityId: orderId,
               changes: {
                  status: { from: existing.status, to: data.status },
                  ...(data.shippingTrackingNumber === undefined
                     ? {}
                     : {
                          shippingTrackingNumber: {
                             from: existing.shippingTrackingNumber,
                             to: data.shippingTrackingNumber,
                          },
                       }),
               },
            })

            let eventType: 'shipped' | 'delivered' | 'processing' = 'processing'
            if (data.status === SHIPPED) eventType = 'shipped'
            else if (data.status === DELIVERED) eventType = 'delivered'
            let eventNote: string | null = null
            if (data.status === SHIPPED && data.shippingTrackingNumber)
               eventNote = `کد رهگیری: ${data.shippingTrackingNumber}`
            else if (data.status === DELIVERED && isCodOrder(existing))
               eventNote = ORDER_EVENT_NOTES.codDelivered
            await recordOrderEvent(tx, {
               orderId,
               orderNumber: existing.number,
               customerId: existing.userId,
               type: eventType,
               fromStatus: existing.status,
               toStatus: data.status,
               actorId: admin.id,
               actorLabel: ORDER_ACTOR_LABELS.panel,
               note: eventNote,
               dedupeKey: `status:${orderId}:${existing.status}->${data.status}`,
            })

            return true
         })

         if (!applied) {
            return getErrorResponse(HTTP_CONFLICT_STATUS, ORDER_STATE_CONFLICT)
         }

         /* Only the transition *into* `Shipped` mails the customer; a later
            correction of the tracking number must not send a second copy. */
         if (data.status === SHIPPED) await sendShippingNotification(orderId)

         const order = await prisma.order.findUnique({ where: { id: orderId } })
         return NextResponse.json(order)
      }

      /* A tracking-number correction with no status change: same rule, the
         record commits with the write. */
      const order = await prisma.$transaction(async (tx) => {
         const saved = await tx.order.update({
            where: { id: orderId },
            data: {
               ...(data.shippingTrackingNumber === undefined
                  ? {}
                  : { shippingTrackingNumber: data.shippingTrackingNumber }),
            },
         })
         await recordAudit(tx, {
            actorId: admin.id,
            actorRole: auditActorRole(admin.roles),
            action: ORDER_UPDATE_2,
            entityType: ORDER_2,
            entityId: orderId,
            changes: {
               shippingTrackingNumber: {
                  from: existing.shippingTrackingNumber,
                  to: saved.shippingTrackingNumber,
               },
            },
         })
         if (saved.shippingTrackingNumber !== existing.shippingTrackingNumber) {
            await recordOrderEvent(tx, {
               orderId,
               orderNumber: existing.number,
               customerId: existing.userId,
               type: 'tracking_updated',
               fromStatus: existing.status,
               toStatus: saved.status,
               actorId: admin.id,
               actorLabel: ORDER_ACTOR_LABELS.panel,
               note: saved.shippingTrackingNumber
                  ? `کد رهگیری: ${saved.shippingTrackingNumber}`
                  : null,
               dedupeKey: `tracking:${orderId}:${saved.shippingTrackingNumber ?? ''}`,
            })
         }
         return saved
      })

      return NextResponse.json(order)
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_ORDER, error)
      }

      console.error(ADMIN_ORDER_PATCH_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
