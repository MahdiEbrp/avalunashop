import { PATCH } from '@/app/api/admin/orders/[orderId]/route'

import { ADMIN, call, json, prismaMock, silenceConsole } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

const existing = {
   id: 'o1',
   number: 1,
   userId: 'cust-1',
   status: 'Processing',
   isPaid: false,
   paymentMethodName: 'پرداخت در محل',
   shippingTrackingNumber: null,
}

beforeEach(() => {
   silenceConsole()
   prismaMock.user.findUnique.mockResolvedValue({
      id: 'owner-1',
      isActive: true,
      isBanned: false,
      roles: [{ roleId: 'owner' }],
   })
   prismaMock.user.findMany.mockResolvedValue([])
})

describe('admin order cancel', () => {
   it('cancels COD order, restores stock/coupon, records event', async () => {
      prismaMock.order.findUnique
         .mockResolvedValueOnce(existing)
         .mockResolvedValueOnce({
            ...existing,
            status: 'Cancelled',
            discountCodeId: 'dc1',
            orderItems: [{ productId: 'p1', variantId: null, count: 2 }],
         })
         .mockResolvedValueOnce({ ...existing, status: 'Cancelled' })
      prismaMock.order.updateMany.mockResolvedValue({ count: 1 })
      prismaMock.product.update.mockResolvedValue({})
      prismaMock.discountCode.update.mockResolvedValue({})
      prismaMock.payment.updateMany.mockResolvedValue({ count: 0 })
      prismaMock.orderEvent.findUnique.mockResolvedValue(null)

      const response = await PATCH(
         json({ status: 'Cancelled', cancelReason: 'ناموجود' }, ADMIN),
         call({ orderId: 'o1' })
      )
      expect(response.status).toBe(200)
      expect(prismaMock.product.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: { stock: { increment: 2 } },
         })
      )
      expect(prismaMock.discountCode.update).toHaveBeenCalled()
      expect(prismaMock.orderEvent.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               type: 'cancelled',
               note: expect.stringContaining('ناموجود'),
            }),
         })
      )
      expect(prismaMock.notification.createMany).toHaveBeenCalled()
   })

   it('rejects cancelling a paid order (refund flow instead)', async () => {
      prismaMock.order.findUnique.mockResolvedValue({
         ...existing,
         isPaid: true,
      })
      const response = await PATCH(
         json({ status: 'Cancelled' }, ADMIN),
         call({ orderId: 'o1' })
      )
      expect(response.status).toBe(409)
      expect(prismaMock.order.updateMany).not.toHaveBeenCalled()
   })
})
