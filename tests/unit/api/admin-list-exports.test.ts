import { GET as attributes } from '@/app/api/admin/attributes/export/route'
import { GET as blogs } from '@/app/api/admin/blogs/export/route'
import { GET as brands } from '@/app/api/admin/brands/export/route'
import { GET as codes } from '@/app/api/admin/codes/export/route'
import { GET as inquiries } from '@/app/api/admin/contact-inquiries/export/route'
import { GET as orders } from '@/app/api/admin/orders/export/route'
import { GET as payments } from '@/app/api/admin/payments/export/route'
import { GET as tickets } from '@/app/api/admin/tickets/export/route'

import { prismaMock } from './helpers'

const mocks = vi.hoisted(() => ({
   permission: vi.fn(),
   consume: vi.fn(),
   audit: vi.fn(),
}))
vi.mock('@/lib/require-permission', () => ({
   requirePermission: mocks.permission,
   forbidden: () => new Response(null, { status: 403 }),
}))
vi.mock('@/lib/rate-limit', () => ({
   consumeAll: mocks.consume,
   limitKey: () => 'export',
   clientIp: () => '127.0.0.1',
   ADMIN_WRITE_POLICY: {},
   tooManyRequests: () => new Response(null, { status: 429 }),
}))
vi.mock('@/lib/audit', () => ({ recordAudit: mocks.audit }))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)
const cases = [
   {
      section: 'orders',
      get: orders,
      table: 'order',
      row: {
         id: 'o1',
         number: 1,
         status: 'Processing',
         payable: 100,
         isPaid: true,
         createdAt: new Date('2026-01-01'),
         user: { name: 'علی', phone: '+989123456789' },
         address: null,
         shippingAddressSnapshot: null,
      },
   },
   {
      section: 'payments',
      get: payments,
      table: 'payment',
      row: {
         id: 'p1',
         number: 1,
         status: 'Paid',
         payable: 100,
         createdAt: new Date('2026-01-01'),
         isSuccessful: true,
         order: { number: 2 },
      },
   },
   {
      section: 'codes',
      get: codes,
      table: 'discountCode',
      row: {
         id: 'c1',
         code: 'SALE',
         description: null,
         percent: 20,
         stock: 5,
         maxDiscountAmount: 100,
         minOrderAmount: 10,
         startDate: new Date('2026-01-01'),
         endDate: new Date('2026-12-01'),
      },
   },
   {
      section: 'brands',
      get: brands,
      table: 'brand',
      row: { id: 'b1', title: 'نایک', _count: { products: 1 } },
   },
   {
      section: 'attributes',
      get: attributes,
      table: 'attributeDefinition',
      row: {
         id: 'a1',
         name: 'رنگ',
         key: 'color',
         type: 'SELECT',
         unit: null,
         isActive: true,
         isRequired: false,
         group: null,
         _count: { options: 1, values: 1 },
      },
   },
   {
      section: 'tickets',
      get: tickets,
      table: 'ticket',
      row: {
         id: 't1',
         number: 1,
         subject: 'پشتیبانی',
         status: 'OPEN',
         priority: 'NORMAL',
         customer: { name: 'علی', email: null, phone: null },
         createdAt: new Date('2026-01-01'),
         lastMessageAt: new Date('2026-01-01'),
      },
   },
   {
      section: 'blogs',
      get: blogs,
      table: 'blog',
      row: {
         slug: 'article',
         title: '=1+1',
         author: { name: 'علی' },
         isPublished: true,
         createdAt: new Date('2026-01-01'),
         publishedAt: null,
      },
   },
   {
      section: 'contact-inquiries',
      get: inquiries,
      table: 'contactInquiry',
      row: {
         id: 'i1',
         name: 'علی',
         email: 'a@example.com',
         phone: '+989123456789',
         subject: 'سلام',
         message: 'پیام',
         status: 'OPEN',
         createdAt: new Date('2026-01-01'),
      },
   },
] as const
const request = (section: string, query = '') =>
   new Request(`http://localhost/api/admin/${section}/export${query}`)

beforeEach(() => {
   vi.clearAllMocks()
   mocks.permission.mockResolvedValue({ id: 'owner-1', roles: ['owner'] })
   mocks.consume.mockResolvedValue({ allowed: true })
   for (const { table, row } of cases) {
      prismaMock[table].count.mockResolvedValue(2)
      prismaMock[table].findMany.mockResolvedValue([row])
   }
})

describe.each(cases)('$section export', ({ section, get, table }) => {
   it('enforces permission, quota, format, and row limit', async () => {
      mocks.permission.mockResolvedValueOnce(null)
      const denied = await get(request(section))
      expect(denied.status).toBe(403)
      const invalid = await get(request(section, '?format=pdf'))
      expect(invalid.status).toBe(400)
      mocks.consume.mockResolvedValueOnce({ allowed: false })
      const limited = await get(request(section))
      expect(limited.status).toBe(429)
      const response = await get(
         request(section, '?format=csv-semicolon&page=100')
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('X-Export-Truncated')).toBe('1')
      expect(prismaMock[table].findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 5000 })
      )
      expect(await response.text()).toContain(';')
   })
})

it('does not select payment credentials, card hashes or ticket message bodies', async () => {
   await payments(request('payments'))
   await tickets(request('tickets'))
   for (const [table, fields] of [
      ['payment', ['cardPan', 'cardHash', 'paymentUrl']],
      ['ticket', ['messages']],
   ] as const) {
      const select = prismaMock[table].findMany.mock.calls[0]?.[0]?.select
      for (const field of fields) expect(select).not.toHaveProperty(field)
   }
})
