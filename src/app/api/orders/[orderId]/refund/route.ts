import {
   ORDER_ACTOR_LABELS,
   recordOrderEvent,
} from '@/lib/order-events'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { MAX_TOMAN } from '@/lib/money'
import { notifyRefundReceived } from '@/lib/notifications'
import prisma from '@/lib/prisma'
import { rejectBannedUser } from '@/lib/user-guard'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_REASON_5 = 5
const MIN_REASON_500 = 500
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const USER_ID_HEADER = 'X-USER-ID' as const
const CONTRACT_UNAUTHORIZED = 'UNAUTHORIZED' as const
const CODE_ORDER_ID_REQUIRED = 'ORDER_ID_REQUIRED' as const
const CODE_ORDER_NOT_FOUND = 'ORDER_NOT_FOUND' as const
const CONTRACT_REFUNDPROCESSING = 'RefundProcessing' as const
const CONTRACT_REFUNDCOMPLETED = 'RefundCompleted' as const
const CODE_REFUND_ALREADY_REQUESTED = 'REFUND_ALREADY_REQUESTED' as const
const CODE_ORDER_NOT_ELIGIBLE_FOR_REFUND =
   'ORDER_NOT_ELIGIBLE_FOR_REFUND' as const
const CODE_REFUND_AMOUNT_EXCEEDS_PAYABLE =
   'REFUND_AMOUNT_EXCEEDS_PAYABLE' as const
const CODE_ORDER_STATE_CONFLICT = 'ORDER_STATE_CONFLICT' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_INVALID_REFUND_REQUEST = 'INVALID_REFUND_REQUEST' as const
const CODE_ORDER_REFUND_POST = '[ORDER_REFUND_POST]' as const
const CODE_INTERNAL_ERROR = 'INTERNAL_ERROR' as const

const ELIGIBLE_REFUND_STATUSES = new Set(['Processing', 'Shipped', 'Delivered'])

const refundRequestSchema = z.object({
   reason: z.string().trim().min(MIN_REASON_5).max(MIN_REASON_500),
   /* Whole Toman, and bounded: a refund larger than the order is rejected
      again below once the payable is known. */
   amount: z.number().int().positive().max(MAX_TOMAN).optional(),
})

type RouteContext = Readonly<{ params: Promise<{ orderId: string }> }>

function isUniqueConstraintError(error: unknown): boolean {
   return (
      typeof error === 'object' &&
      error !== null &&
      CONTRACT_CODE in error &&
      error.code === CONTRACT_P2002
   )
}

async function POSTImpl(req: Request, { params }: RouteContext) {
   const userId = req.headers.get(USER_ID_HEADER)
   if (!userId) {
      return NextResponse.json(
         { message: CONTRACT_UNAUTHORIZED },
         { status: 401 }
      )
   }

   const { orderId } = await params
   if (!orderId) {
      return NextResponse.json(
         { message: CODE_ORDER_ID_REQUIRED },
         { status: 400 }
      )
   }

   try {
      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const data = refundRequestSchema.parse(await req.json())
      const order = await prisma.order.findFirst({
         where: { id: orderId, userId },
         select: {
            id: true,
            number: true,
            status: true,
            isPaid: true,
            payable: true,
            user: { select: { email: true } },
            refund: {
               select: {
                  id: true,
               },
            },
         },
      })

      if (!order) {
         return NextResponse.json(
            { message: CODE_ORDER_NOT_FOUND },
            { status: 404 }
         )
      }

      if (
         order.refund ||
         order.status === CONTRACT_REFUNDPROCESSING ||
         order.status === CONTRACT_REFUNDCOMPLETED
      ) {
         return NextResponse.json(
            { message: CODE_REFUND_ALREADY_REQUESTED },
            { status: 409 }
         )
      }

      if (!order.isPaid || !ELIGIBLE_REFUND_STATUSES.has(order.status)) {
         return NextResponse.json(
            { message: CODE_ORDER_NOT_ELIGIBLE_FOR_REFUND },
            { status: 409 }
         )
      }

      const amount = data.amount ?? order.payable
      if (amount > order.payable) {
         return NextResponse.json(
            { message: CODE_REFUND_AMOUNT_EXCEEDS_PAYABLE },
            { status: 400 }
         )
      }

      const refund = await prisma.$transaction(async (tx) => {
         const updated = await tx.order.updateMany({
            where: {
               id: orderId,
               userId,
               isPaid: true,
               status: order.status,
            },
            data: { status: CONTRACT_REFUNDPROCESSING },
         })
         if (updated.count !== 1) {
            throw new Error(CODE_ORDER_STATE_CONFLICT)
         }

         const created = await tx.refund.create({
            data: {
               orderId,
               amount,
               reason: data.reason,
               /* Remember what to restore if an operator denies the request. */
               previousStatus: order.status,
            },
            select: {
               id: true,
               orderId: true,
               amount: true,
               reason: true,
               createdAt: true,
            },
         })
         await recordOrderEvent(tx, {
            orderId,
            orderNumber: order.number,
            customerId: userId,
            type: 'refund_requested',
            fromStatus: order.status,
            toStatus: CONTRACT_REFUNDPROCESSING,
            actorId: userId,
            actorLabel: ORDER_ACTOR_LABELS.customer,
            note: data.reason,
            metadata: { amount },
            dedupeKey: `refund-requested:${created.id}`,
         })
         return created
      })

      /* Tell the customer the request was received; the decision email comes
         later from the admin panel. A mail failure is logged, never returned:
         the refund request is already recorded. */
      await notifyRefundReceived({
         email: order.user?.email,
         orderNumber: order.number,
         amount: refund.amount,
         context: { orderId, orderNumber: order.number, userId },
      })

      return NextResponse.json(
         { refund, status: CONTRACT_REFUNDPROCESSING },
         { status: 201, headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER } }
      )
   } catch (error) {
      if (error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_REFUND_REQUEST },
            { status: 400 }
         )
      }
      if (
         (error instanceof Error &&
            error.message === CODE_ORDER_STATE_CONFLICT) ||
         isUniqueConstraintError(error)
      ) {
         return NextResponse.json(
            { message: CODE_REFUND_ALREADY_REQUESTED },
            { status: 409 }
         )
      }
      console.error(CODE_ORDER_REFUND_POST, error)
      return NextResponse.json(
         { message: CODE_INTERNAL_ERROR },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
