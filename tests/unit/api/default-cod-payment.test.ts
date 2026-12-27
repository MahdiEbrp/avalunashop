import { PATCH as adminOrderPATCH } from '@/app/api/admin/orders/[orderId]/route'
import {
   GET as adminDefaultGET,
   PATCH as adminDefaultPATCH,
} from '@/app/api/admin/payment-providers/default/route'
import { POST as ordersPOST } from '@/app/api/orders/route'
import { GET as settingsGET } from '@/app/api/store-settings/route'
import { reconcilePendingOrders } from '@/lib/payments/reconcile-pending-orders'

import {
   ADMIN,
   USER,
   call,
   get,
   json,
   mockUserReads,
   orderJson,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/payments/tabapay', () => ({
   verifyTabapayPayment: vi.fn(),
}))
vi.mock('@/lib/notifications', () => ({
   notifyOrderPaid: vi.fn(),
   notifyOrderShipped: vi.fn(),
}))

const cart = {
   items: [
      {
         count: 2,
         productId: 'p1',
         variantId: null,
         variant: null,
         product: {
            price: 100,
            discount: 0,
            stock: 10,
            isAvailable: true,
            status: 'PUBLISHED',
            _count: { variants: 0 },
         },
      },
   ],
}

function stubCheckout({
   gateways = [] as { code: string; mode: string }[],
   codEnabled = true,
} = {}) {
   prismaMock.address.findFirst.mockResolvedValue({
      id: 'ad1',
      city: 'تهران',
      address: 'خیابان آزمایشی',
      phone: '09120000000',
      postalCode: '1234567890',
      country: 'IRI',
   })
   prismaMock.cart.findUnique.mockResolvedValue(cart)
   prismaMock.product.updateMany.mockResolvedValue({ count: 1 })
   prismaMock.shippingMethod.count.mockResolvedValue(0)
   prismaMock.paymentProvider.findMany.mockResolvedValue(gateways)
   prismaMock.storeSetting.findUnique.mockResolvedValue({
      defaultPostpaidShippingEnabled: true,
      defaultCodPaymentEnabled: codEnabled,
      taxEnabled: false,
      taxRate: 0,
   })
   prismaMock.order.create.mockResolvedValue({
      id: 'o1',
      number: 42,
      status: 'Processing',
      paymentMethodName: 'پرداخت در محل',
   })
   prismaMock.cartItem.findFirst.mockResolvedValue({ id: 'ci1', count: 2 })
   prismaMock.cartItem.delete.mockResolvedValue({ id: 'ci1' })
}

beforeEach(() => {
   silenceConsole()
   mockUserReads(prismaMock, null)
})

describe('POST /api/orders — پرداخت در محل default', () => {
   it('places a confirmed COD order with no gateway and clears the cart', async () => {
      stubCheckout()

      const response = await ordersPOST(
         orderJson({ addressId: 'ad1', paymentMethodId: 'default-cod' }, USER)
      )

      expect(response.status).toBe(201)
      const created = prismaMock.order.create.mock.calls[0][0] as {
         data: Record<string, unknown>
      }
      /* Confirmed (Processing) but NOT paid, and named clearly. */
      expect(created.data).toMatchObject({
         status: 'Processing',
         paymentMethodName: 'پرداخت در محل',
         payable: 200,
      })
      expect(created.data.isPaid).toBeUndefined()
      /* Stock reserved and the bought cart line removed in the transaction. */
      expect(prismaMock.product.updateMany).toHaveBeenCalled()
      expect(prismaMock.cartItem.delete).toHaveBeenCalledWith({
         where: { id: 'ci1' },
      })
   })

   it('defaults to COD when no payment method is sent and no gateway is active', async () => {
      stubCheckout()

      const response = await ordersPOST(orderJson({ addressId: 'ad1' }, USER))

      expect(response.status).toBe(201)
      const created = prismaMock.order.create.mock.calls[0][0] as {
         data: Record<string, unknown>
      }
      expect(created.data.status).toBe('Processing')
      expect(created.data.paymentMethodName).toBe('پرداخت در محل')
   })

   it('rejects an explicit COD choice while a gateway is active', async () => {
      stubCheckout({ gateways: [{ code: 'tabapay', mode: 'Live' }] })

      const response = await ordersPOST(
         orderJson({ addressId: 'ad1', paymentMethodId: 'default-cod' }, USER)
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
         message: 'PAYMENT_METHOD_UNAVAILABLE',
      })
      expect(prismaMock.order.create).not.toHaveBeenCalled()
   })

   it('rejects COD when the admin disabled the default', async () => {
      stubCheckout({ codEnabled: false })

      const response = await ordersPOST(
         orderJson({ addressId: 'ad1', paymentMethodId: 'default-cod' }, USER)
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
         message: 'PAYMENT_METHOD_UNAVAILABLE',
      })
      expect(prismaMock.order.create).not.toHaveBeenCalled()
   })

   it('rejects the order when neither a gateway nor COD is available', async () => {
      stubCheckout({ codEnabled: false })

      const response = await ordersPOST(orderJson({ addressId: 'ad1' }, USER))

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
         message: 'NO_PAYMENT_METHOD_AVAILABLE',
      })
      expect(prismaMock.order.create).not.toHaveBeenCalled()
   })

   it('keeps the gateway flow (PendingPayment, cart kept) while a gateway is active', async () => {
      stubCheckout({ gateways: [{ code: 'tabapay', mode: 'Live' }] })
      prismaMock.order.create.mockResolvedValue({
         id: 'o1',
         number: 42,
         status: 'PendingPayment',
         paymentMethodName: null,
      })

      const response = await ordersPOST(orderJson({ addressId: 'ad1' }, USER))

      expect(response.status).toBe(201)
      const created = prismaMock.order.create.mock.calls[0][0] as {
         data: Record<string, unknown>
      }
      expect(created.data.status).toBe('PendingPayment')
      expect(created.data.paymentMethodName).toBeNull()
      expect(prismaMock.cartItem.delete).not.toHaveBeenCalled()
   })
})

describe('GET /api/store-settings — payment offer', () => {
   it('offers the gateway while one is active', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         taxEnabled: true,
         taxRate: 0.09,
         taxLabel: 'مالیات',
         currency: 'IRT',
         defaultCodPaymentEnabled: true,
      })
      prismaMock.paymentProvider.findMany.mockResolvedValue([
         { code: 'tabapay', mode: 'Live' },
      ])

      const response = await settingsGET()
      const body = await response.json()
      expect(body.paymentMethod.kind).toBe('gateway')
   })

   it('offers nothing when COD is disabled and no gateway is active', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         taxEnabled: true,
         taxRate: 0.09,
         taxLabel: 'مالیات',
         currency: 'IRT',
         defaultCodPaymentEnabled: false,
      })
      prismaMock.paymentProvider.findMany.mockResolvedValue([])

      const response = await settingsGET()
      const body = await response.json()
      expect(body.paymentMethod.kind).toBe('none')
   })

   it('does not let a fake provider suppress COD in production', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         taxEnabled: true,
         taxRate: 0.09,
         taxLabel: 'مالیات',
         currency: 'IRT',
         defaultCodPaymentEnabled: true,
      })
      prismaMock.paymentProvider.findMany.mockResolvedValue([
         { code: 'fake', mode: 'Fake' },
      ])
      try {
         vi.stubEnv('NODE_ENV', 'production')
         const prodResponse = await settingsGET()
         const prodBody = await prodResponse.json()
         expect(prodBody.paymentMethod.kind).toBe('cod')

         vi.stubEnv('NODE_ENV', 'development')
         const devResponse = await settingsGET()
         const devBody = await devResponse.json()
         expect(devBody.paymentMethod.kind).toBe('gateway')
      } finally {
         vi.unstubAllEnvs()
      }
   })
})

describe('/api/admin/payment-providers/default', () => {
   it('reports COD in effect with no gateway', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         defaultCodPaymentEnabled: true,
      })
      prismaMock.paymentProvider.findMany.mockResolvedValue([])

      const response = await adminDefaultGET(get(ADMIN))
      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({
         enabled: true,
         activeGatewayCount: 0,
         inEffect: true,
      })
   })

   it('reports COD suppressed by an active gateway', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         defaultCodPaymentEnabled: true,
      })
      prismaMock.paymentProvider.findMany.mockResolvedValue([
         { code: 'tabapay', mode: 'Live' },
      ])

      const response = await adminDefaultGET(get(ADMIN))
      const body = await response.json()
      expect(body).toEqual({
         enabled: true,
         activeGatewayCount: 1,
         inEffect: false,
      })
   })

   it('toggles the default off', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         defaultCodPaymentEnabled: false,
      })
      prismaMock.paymentProvider.findMany.mockResolvedValue([])
      prismaMock.storeSetting.upsert.mockResolvedValue({ id: 'default' })

      const response = await adminDefaultPATCH(json({ enabled: false }, ADMIN))
      expect(response.status).toBe(200)
      expect(prismaMock.storeSetting.upsert).toHaveBeenCalledWith(
         expect.objectContaining({
            update: { defaultCodPaymentEnabled: false },
         })
      )
      await expect(response.json()).resolves.toMatchObject({
         enabled: false,
         inEffect: false,
      })
   })

   it('forbids a caller without an admin session', async () => {
      const response = await adminDefaultGET(get())
      expect(response.status).toBe(403)
   })
})

describe('reconciliation sweep — COD orders', () => {
   it('never releases a پرداخت در محل order', async () => {
      prismaMock.$queryRaw.mockResolvedValue([{ locked: true }])
      prismaMock.order.findMany
         .mockResolvedValueOnce([
            {
               id: 'cod-1',
               isPaid: false,
               paymentMethodName: 'پرداخت در محل',
               payable: 200,
               updatedAt: new Date(),
               payments: [],
            },
         ])
         .mockResolvedValueOnce([])

      const result = await reconcilePendingOrders({ now: new Date() })

      expect(result.releasedOrderIds).toEqual([])
      expect(prismaMock.order.updateMany).not.toHaveBeenCalled()
   })
})

describe('PATCH /api/admin/orders/[orderId] — COD fulfilment', () => {
   it('advances an unpaid COD order and marks it paid on delivery', async () => {
      prismaMock.order.findUnique
         .mockResolvedValueOnce({
            id: 'o1',
            status: 'Shipped',
            isPaid: false,
            paymentMethodName: 'پرداخت در محل',
            shippingTrackingNumber: '123',
         })
         .mockResolvedValue({ id: 'o1', status: 'Delivered', isPaid: true })
      prismaMock.order.updateMany.mockResolvedValue({ count: 1 })

      const response = await adminOrderPATCH(
         json({ status: 'Delivered' }, ADMIN),
         call({ orderId: 'o1' })
      )

      expect(response.status).toBe(200)
      expect(prismaMock.order.updateMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({ isPaid: false }),
            data: expect.objectContaining({
               status: 'Delivered',
               isCompleted: true,
               isPaid: true,
            }),
         })
      )
   })
})
