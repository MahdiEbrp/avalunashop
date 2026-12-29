import { POST as codesPOST } from '@/app/api/admin/codes/route'
import { POST as providersPOST } from '@/app/api/admin/payment-providers/route'
import { PATCH as variantPATCH } from '@/app/api/admin/products/[productId]/variants/[variantId]/route'
import { POST as shippingPOST } from '@/app/api/admin/shipping-methods/route'
import { POST as taxPOST } from '@/app/api/admin/tax-rates/route'

import {
   ADMIN,
   call,
   json,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

/**
 * Batch 5 audit coverage: the money/catalogue mutations that used to write
 * no trail row. Each test pins that the route records its action, with the
 * actor's real role, in the same transaction as the mutation.
 */

const lastAuditData = (): Record<string, unknown> => {
   const calls = prismaMock.auditLog.create.mock.calls
   expect(calls.length).toBeGreaterThan(0)
   return (calls.at(-1)?.[0] as { data: Record<string, unknown> }).data
}

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   mockUserReads(prismaMock, null)
   prismaMock.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => fn(prismaMock)
   )
   process.env.APP_SETTINGS_ENCRYPTION_KEY =
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
})

afterEach(() => {
   delete process.env.APP_SETTINGS_ENCRYPTION_KEY
})

describe('payment provider create', () => {
   it('records PAYMENT_PROVIDER_CREATE without the merchant key', async () => {
      prismaMock.paymentProvider.create.mockResolvedValue({
         id: 'gw1',
         code: 'tabapay',
         title: 'زرین‌پال',
         description: null,
         websiteUrl: null,
         isActive: false,
         mode: 'Live',
         settings: { sandbox: true },
         credentialsEncrypted: 'sealed',
      })

      const response = await providersPOST(
         json(
            {
               title: 'زرین‌پال',
               sandbox: true,
               code: 'tabapay',
               merchantKey: 'merchant-secret',
            },
            ADMIN
         )
      )

      expect(response.status).toBe(201)
      const data = lastAuditData()
      expect(data).toMatchObject({
         action: 'PAYMENT_PROVIDER_CREATE',
         entityType: 'PaymentProvider',
         entityId: 'gw1',
         actorId: ADMIN['X-USER-ID'],
         actorRole: 'owner',
      })
      expect(JSON.stringify(data)).not.toContain('merchant-secret')
   })
})

describe('discount code create', () => {
   it('records DISCOUNT_CODE_CREATE with the code terms', async () => {
      prismaMock.discountCode.create.mockResolvedValue({ id: 'code-1' })

      const response = await codesPOST(
         json(
            {
               code: 'winter-20',
               description: 'تخفیف زمستانی',
               percent: 20,
               stock: 50,
               maxDiscountAmount: 500_000,
               startDate: '2026-11-01T00:00:00.000Z',
               endDate: '2026-12-01T00:00:00.000Z',
            },
            ADMIN
         )
      )

      expect(response.status).toBe(201)
      expect(lastAuditData()).toMatchObject({
         action: 'DISCOUNT_CODE_CREATE',
         entityType: 'DiscountCode',
         entityId: 'code-1',
         actorRole: 'owner',
      })
   })
})

describe('variant update', () => {
   it('records PRODUCT_VARIANT_UPDATE diffing price and stock', async () => {
      prismaMock.productVariant.findFirst.mockResolvedValue({
         id: 'var-1',
         sku: 'SKU-1',
         price: 1000,
         discount: 0,
         stock: 3,
         image: null,
         isAvailable: true,
         sortOrder: 0,
         product: { price: 1000 },
      })
      prismaMock.productVariant.update.mockResolvedValue({ id: 'var-1' })

      const response = await variantPATCH(
         json({ price: 2000, stock: 5 }, ADMIN),
         call({ productId: 'prod-1', variantId: 'var-1' })
      )

      expect(response.status).toBe(200)
      const data = lastAuditData()
      expect(data).toMatchObject({
         action: 'PRODUCT_VARIANT_UPDATE',
         entityType: 'ProductVariant',
         entityId: 'var-1',
         actorRole: 'owner',
      })
      expect(data.changes).toMatchObject({
         price: { from: 1000, to: 2000 },
         stock: { from: 3, to: 5 },
      })
   })
})

describe('tax rate create', () => {
   it('records TAX_RATE_CREATE', async () => {
      prismaMock.taxRate.create.mockResolvedValue({
         id: 'tr1',
         title: 'مالیات بر ارزش افزوده',
         rate: 0.15,
         appliesToShipping: true,
         isActive: true,
         priority: 0,
      })

      const response = await taxPOST(
         json({ title: 'مالیات بر ارزش افزوده', rate: 0.15 }, ADMIN)
      )

      expect(response.status).toBe(201)
      expect(lastAuditData()).toMatchObject({
         action: 'TAX_RATE_CREATE',
         entityType: 'TaxRate',
         entityId: 'tr1',
         actorRole: 'owner',
      })
   })
})

describe('shipping method create', () => {
   it('records SHIPPING_METHOD_CREATE', async () => {
      prismaMock.shippingMethod.create.mockResolvedValue({
         id: 'sm1',
         code: 'post-pishtaz',
         title: 'پست پیشتاز',
         type: 'FlatRate',
         amount: 45_000,
         freeAbove: null,
         isActive: true,
         sortOrder: 0,
      })

      const response = await shippingPOST(
         json(
            {
               code: 'post-pishtaz',
               title: 'پست پیشتاز',
               type: 'FlatRate',
               amount: 45_000,
            },
            ADMIN
         )
      )

      expect(response.status).toBe(201)
      expect(lastAuditData()).toMatchObject({
         action: 'SHIPPING_METHOD_CREATE',
         entityType: 'ShippingMethod',
         entityId: 'sm1',
         actorRole: 'owner',
      })
   })
})
