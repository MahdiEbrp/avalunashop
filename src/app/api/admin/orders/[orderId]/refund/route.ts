import {
   ORDER_ACTOR_LABELS,
   recordOrderEvent,
} from '@/lib/order-events'
import { recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { notifyRefundDecision } from '@/lib/notifications'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const ACTION = 'action' as const
const COMPLETE = 'complete' as const
const TRIPLE_COUNT = 3
const HTTP_INTERNAL_ERROR_STATUS = 500
const DENY = 'deny' as const
const ORDERS = 'orders' as const
const WRITE = 'write' as const
const HTTP_NOT_FOUND_STATUS = 404
const REFUND_NOT_FOUND = 'REFUND NOT FOUND' as const
const REFUND_PROCESSING = 'RefundProcessing' as const
const HTTP_CONFLICT_STATUS = 409
const INVALID_REFUND_STATE = 'INVALID REFUND STATE' as const
const PROCESSING = 'Processing' as const
const REFUND_COMPLETED = 'RefundCompleted' as const
const COMPLETED_2 = 'COMPLETED' as const
const DENIED_2 = 'DENIED' as const
const REFUND_STATE_CONFLICT_2 = 'REFUND_STATE_CONFLICT' as const
const ADMIN = 'admin' as const
const REFUND_COMPLETE_2 = 'REFUND_COMPLETE' as const
const REFUND_DENY_2 = 'REFUND_DENY' as const
const REFUND_2 = 'Refund' as const
const HTTP_BAD_REQUEST_STATUS = 400
const INVALID_REFUND_DECISION = 'INVALID REFUND DECISION' as const
const REFUND_STATE_CONFLICT_3 = 'REFUND STATE CONFLICT' as const
const ADMIN_ORDER_REFUND_PATCH_2 = '[ADMIN_ORDER_REFUND_PATCH]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const refundDecisionSchema = z.discriminatedUnion(ACTION, [
   z.object({
      action: z.literal(COMPLETE),
      manualConfirmation: z.literal(true),
      note: z.string().trim().min(TRIPLE_COUNT).max(HTTP_INTERNAL_ERROR_STATUS),
   }),
   z.object({
      action: z.literal(DENY),
      note: z.string().trim().min(TRIPLE_COUNT).max(HTTP_INTERNAL_ERROR_STATUS),
   }),
])

type RouteContext = Readonly<{ params: Promise<{ orderId: string }> }>

async function PATCHImpl(req: Request, { params }: RouteContext) {
   const admin = await requirePermission(req, ORDERS, WRITE)
   if (!admin) return forbidden()

   const { orderId } = await params

   try {
      const decision = refundDecisionSchema.parse(await req.json())
      const existing = await prisma.order.findUnique({
         where: { id: orderId },
         select: {
            id: true,
            number: true,
            status: true,
            isPaid: true,
            userId: true,
            discountCodeId: true,
            user: { select: { email: true } },
            orderItems: {
               select: { productId: true, variantId: true, count: true },
            },
            refund: {
               select: {
                  id: true,
                  amount: true,
                  reason: true,
                  previousStatus: true,
               },
            },
         },
      })

      if (!existing?.refund) {
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, REFUND_NOT_FOUND)
      }

      if (!existing.isPaid || existing.status !== REFUND_PROCESSING) {
         return getErrorResponse(HTTP_CONFLICT_STATUS, INVALID_REFUND_STATE)
      }

      /* A denied refund returns the order to the fulfilment state it came from.
         `Denied` is terminal: `getNextOrderStatuses` has no path out of it, so a
         shipped or delivered order denied a refund could never be delivered or
         completed again. Rows created before `previousStatus` existed fall back
         to `Processing`, the only status a refund can be requested from that is
         still forward-movable when nothing better is known. */
      const restoredStatus = existing.refund.previousStatus ?? PROCESSING
      const nextStatus =
         decision.action === COMPLETE ? REFUND_COMPLETED : restoredStatus
      const auditTag = decision.action === COMPLETE ? COMPLETED_2 : DENIED_2
      const existingRefund = existing.refund

      const updatedRefund = await prisma.$transaction(async (tx) => {
         const updated = await tx.order.updateMany({
            where: {
               id: orderId,
               isPaid: true,
               status: REFUND_PROCESSING,
            },
            data: { status: nextStatus },
         })
         if (updated.count !== 1) {
            throw new Error(REFUND_STATE_CONFLICT_2)
         }

         /* A completed refund reverses the sale, so the stock the checkout
            reserved — and the coupon redemption it consumed — are handed back,
            exactly like a released pending order. Denying a refund changes
            nothing physical, so nothing is returned. */
         if (decision.action === COMPLETE) {
            for (const item of existing.orderItems) {
               if (item.variantId) {
                  /* Variant sales return VARIANT stock; `updateMany` so a
                     since-deleted variant cannot fail the refund. */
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

            if (existing.discountCodeId) {
               await tx.discountCode.update({
                  where: { id: existing.discountCodeId },
                  data: { stock: { increment: 1 } },
               })
            }
         }

         const formatExistingRefundReasonAuditTagDecisionNote = () => {
            const formatted =
               `${existingRefund.reason} | [${auditTag}] ${decision.note}` as const
            return formatted
         }
         const refund = await tx.refund.update({
            where: { id: existingRefund.id },
            data: {
               reason: formatExistingRefundReasonAuditTagDecisionNote(),
            },
            select: {
               id: true,
               orderId: true,
               amount: true,
               reason: true,
               updatedAt: true,
            },
         })

         /* The decision moves money out of the store, so it is recorded in the
            same transaction that moves it. `note` is the operator's own words
            and is the part an investigation needs most. */
         await recordAudit(tx, {
            actorId: admin.id,
            actorRole: ADMIN,
            action:
               decision.action === COMPLETE ? REFUND_COMPLETE_2 : REFUND_DENY_2,
            entityType: REFUND_2,
            entityId: refund.id,
            changes: { status: { from: existing.status, to: nextStatus } },
            metadata: {
               orderId,
               orderNumber: existing.number,
               amount: refund.amount,
               note: decision.note,
            },
         })

         await recordOrderEvent(tx, {
            orderId,
            orderNumber: existing.number,
            customerId: existing.userId,
            type: decision.action === COMPLETE ? 'refunded' : 'refund_denied',
            fromStatus: existing.status,
            toStatus: nextStatus,
            actorId: admin.id,
            actorLabel: ORDER_ACTOR_LABELS.panel,
            note: decision.note,
            metadata: { amount: refund.amount },
            dedupeKey: `refund-decision:${refund.id}:${decision.action}`,
         })

         return refund
      })

      /* The customer is told in writing. Deliberately after the commit and
         non-blocking: a mail outage must not undo an operator's decision. */
      await notifyRefundDecision({
         email: existing.user.email,
         orderNumber: existing.number,
         amount: updatedRefund.amount,
         approved: decision.action === COMPLETE,
         context: {
            orderId,
            orderNumber: existing.number,
            userId: existing.userId,
         },
      })

      return NextResponse.json({
         orderId,
         status: nextStatus,
         refund: updatedRefund,
      })
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_REFUND_DECISION,
            error
         )
      }
      if (error instanceof Error && error.message === REFUND_STATE_CONFLICT_2) {
         return getErrorResponse(HTTP_CONFLICT_STATUS, REFUND_STATE_CONFLICT_3)
      }
      console.error(ADMIN_ORDER_REFUND_PATCH_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
