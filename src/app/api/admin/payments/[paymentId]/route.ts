import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'

const PAYMENTS = 'payments' as const
const READ = 'read' as const
const HTTP_NOT_FOUND_STATUS = 404
const PAYMENT_NOT_FOUND = 'PAYMENT NOT FOUND' as const
const ADMIN_PAYMENT_GET_2 = '[ADMIN_PAYMENT_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const PAYMENT_SETTLEMENT_READ_ONLY_2 = 'PAYMENT_SETTLEMENT_READ_ONLY' as const
const HTTP_GET_METHOD = 'GET' as const

type RouteContext = Readonly<{ params: Promise<{ paymentId: string }> }>

export async function GET(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, PAYMENTS, READ))) return forbidden()

   const { paymentId } = await params

   try {
      const payment = await prisma.payment.findUnique({
         where: { id: paymentId },
         /* Explicit select: the full row carries cardPan, cardHash and the
            gateway paymentUrl, none of which a payments:read holder needs. */
         select: {
            id: true,
            number: true,
            status: true,
            refId: true,
            fee: true,
            isSuccessful: true,
            payable: true,
            providerId: true,
            userId: true,
            orderId: true,
            createdAt: true,
            updatedAt: true,
            provider: {
               select: {
                  id: true,
                  code: true,
                  title: true,
                  description: true,
                  websiteUrl: true,
                  isActive: true,
               },
            },
            order: { select: { id: true, number: true, status: true } },
            user: { select: { id: true, name: true, email: true } },
         },
      })

      if (!payment)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, PAYMENT_NOT_FOUND)

      return NextResponse.json(payment)
   } catch (error) {
      console.error(ADMIN_PAYMENT_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function PATCHImpl(req: Request, _context: RouteContext) {
   if (!(await requirePermission(req, PAYMENTS, READ))) return forbidden()

   /* Payment settlement is evidence from the verified gateway callback.
      Admin edits must never be able to mark a payment paid or rewrite its
      amount; reconciliation belongs in a separate audited workflow. */
   return NextResponse.json(
      { message: PAYMENT_SETTLEMENT_READ_ONLY_2 },
      { status: 405, headers: { Allow: HTTP_GET_METHOD } }
   )
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
