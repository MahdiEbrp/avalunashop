import { GET as providersGet } from '@/app/api/admin/payment-providers/export/route'
import { GET as shippingGet } from '@/app/api/admin/shipping-methods/export/route'
import { GET as taxGet } from '@/app/api/admin/tax-rates/export/route'

import { prismaMock } from './helpers'

const gate = vi.hoisted(() => ({
   permission: vi.fn(),
   consume: vi.fn(),
   audit: vi.fn(),
}))
vi.mock('@/lib/require-permission', () => ({
   requirePermission: gate.permission,
   forbidden: () => new Response(null, { status: 403 }),
}))
vi.mock('@/lib/rate-limit', () => ({
   consumeAll: gate.consume,
   limitKey: () => 'export',
   clientIp: () => '127.0.0.1',
   ADMIN_WRITE_POLICY: {},
   tooManyRequests: () => new Response(null, { status: 429 }),
}))
vi.mock('@/lib/audit', () => ({ recordAudit: gate.audit }))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

beforeEach(() => {
   vi.clearAllMocks()
   gate.permission.mockResolvedValue({ id: 'owner-1', roles: ['owner'] })
   gate.consume.mockResolvedValue({ allowed: true })
   prismaMock.taxRate.count.mockResolvedValue(1)
   prismaMock.taxRate.findMany.mockResolvedValue([
      {
         id: 't1',
         title: '=1+1',
         rate: 0.09,
         isActive: true,
         appliesToShipping: true,
         priority: 1,
         createdAt: new Date('2026-01-01'),
      },
   ])
   prismaMock.shippingMethod.count.mockResolvedValue(1)
   prismaMock.shippingMethod.findMany.mockResolvedValue([
      {
         id: 's1',
         title: 'ارسال',
         code: 'flat',
         type: 'FlatRate',
         amount: 200,
         isActive: true,
         allowedProvinceIds: [],
         allowedCityIds: [],
         allowedCities: [],
         createdAt: new Date('2026-01-01'),
      },
   ])
   prismaMock.paymentProvider.count.mockResolvedValue(1)
   prismaMock.paymentProvider.findMany.mockResolvedValue([
      {
         id: 'p1',
         title: 'آزمایشی',
         code: 'fake',
         isActive: true,
         mode: 'Fake',
      },
   ])
})

const request = (section: string, query = '') =>
   new Request(`http://localhost/api/admin/${section}/export${query}`)

it.each([
   ['tax-rates', taxGet],
   ['shipping-methods', shippingGet],
   ['payment-providers', providersGet],
] as const)(
   'checks permission, quota and format for %s',
   async (section, get) => {
      gate.permission.mockResolvedValueOnce(null)
      const denied = await get(request(section))
      expect(denied.status).toBe(403)
      const invalid = await get(request(section, '?format=pdf'))
      expect(invalid.status).toBe(400)
      gate.consume.mockResolvedValueOnce({ allowed: false })
      const limited = await get(request(section))
      expect(limited.status).toBe(429)
   }
)

it('exports filtered tax rows with percent as a numeric cell', async () => {
   const result = await taxGet(
      request('tax-rates', '?q=%3D1%2B1&status=active&format=csv-semicolon')
   )
   expect(result.status).toBe(200)
   expect(prismaMock.taxRate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
         take: 5000,
         where: expect.objectContaining({
            isActive: true,
            OR: expect.arrayContaining([
               { title: { contains: '=1+1', mode: 'insensitive' } },
            ]),
         }),
      })
   )
   expect(await result.text()).toContain("'=1+1;9;فعال")
})

it('exports shipping coverage from the same filters as the list', async () => {
   const result = await shippingGet(
      request('shipping-methods', '?type=FlatRate&status=active')
   )
   expect(result.status).toBe(200)
   expect(prismaMock.shippingMethod.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true, type: 'FlatRate' } })
   )
})

it('selects no secrets in payment provider exports', async () => {
   const result = await providersGet(request('payment-providers', '?q=fake'))
   expect(result.status).toBe(200)
   const select = prismaMock.paymentProvider.findMany.mock.calls[0]?.[0]?.select
   expect(select).not.toHaveProperty('credentialsEncrypted')
   expect(select).not.toHaveProperty('settings')
   expect(select).not.toHaveProperty('merchantKey')
   expect(await result.text()).not.toContain('secret')
})
