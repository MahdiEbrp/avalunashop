import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'

const X_USER_ID = 'X-USER-ID' as const
const UNAUTHORIZED = 'Unauthorized' as const
const ORDER_ID_IS_REQUIRED = 'orderId is required' as const
const ORDER_NOT_FOUND = 'Order not found' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const ORDER_GET_2 = '[ORDER_GET]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

export async function GET(
   req: Request,
   { params }: { params: Promise<{ orderId: string }> }
) {
   const { orderId } = await params

   try {
      const userId = req.headers.get(X_USER_ID)

      if (!userId) {
         return new NextResponse(UNAUTHORIZED, { status: 401 })
      }

      if (!orderId) {
         return new NextResponse(ORDER_ID_IS_REQUIRED, { status: 400 })
      }

      // Explicit customer-safe selection: never serialize User, Payment or
      // PaymentProvider relations into a storefront response.
      const order = await prisma.order.findFirst({
         where: { userId, id: orderId },
         select: {
            id: true,
            number: true,
            status: true,
            isPaid: true,
            payable: true,
            shipping: true,
            shippingAddressSnapshot: true,
            createdAt: true,
            shippingTrackingNumber: true,
            shippingCarrierName: true,
            shippingMethodName: true,
            paymentMethodName: true,
            /* Enough for the customer to see that a refund was requested and
               where it stands; the admin audit note is never exposed. */
            refund: {
               select: {
                  id: true,
                  amount: true,
                  createdAt: true,
               },
            },
            events: {
               orderBy: { createdAt: 'asc' },
               select: {
                  id: true,
                  type: true,
                  actorLabel: true,
                  note: true,
                  createdAt: true,
               },
            },
            orderItems: {
               select: {
                  count: true,
                  price: true,
                  discount: true,
                  product: { select: { title: true } },
               },
            },
         },
      })

      if (!order) {
         return new NextResponse(ORDER_NOT_FOUND, { status: 404 })
      }

      return NextResponse.json(order, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(ORDER_GET_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}
