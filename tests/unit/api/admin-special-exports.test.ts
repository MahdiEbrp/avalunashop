import { GET as categoriesGet } from '@/app/api/admin/categories/export/route'
import { GET as notificationsGet } from '@/app/api/admin/notifications/export/route'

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
const request = (section: string, query = '') =>
   new Request(`http://localhost/api/admin/${section}/export${query}`)

beforeEach(() => {
   vi.clearAllMocks()
   gate.permission.mockResolvedValue({ id: 'owner-1', roles: ['owner'] })
   gate.consume.mockResolvedValue({ allowed: true })
   prismaMock.category.count.mockResolvedValue(2)
   prismaMock.category.findMany.mockResolvedValue([
      {
         id: 'root',
         title: 'ریشه',
         description: null,
         image: null,
         parentId: null,
         sortOrder: 1,
         isActive: true,
         _count: { products: 1 },
      },
      {
         id: 'child',
         title: 'زیرشاخه',
         description: null,
         image: null,
         parentId: 'root',
         sortOrder: 2,
         isActive: true,
         _count: { products: 2 },
      },
   ])
   prismaMock.capturedMessage.count.mockResolvedValue(1)
   prismaMock.capturedMessage.findMany.mockResolvedValue([
      {
         id: 'n1',
         channel: 'sms',
         template: 'otp',
         createdAt: new Date('2026-01-01'),
      },
   ])
})

it.each([
   ['categories', categoriesGet],
   ['notifications', notificationsGet],
] as const)(
   'rejects unauthorized, invalid format and rate limits for %s',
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

it('exports filtered category paths, not only the current page', async () => {
   const response = await categoriesGet(
      request('categories', '?q=زیرشاخه&page=2')
   )
   expect(response.status).toBe(200)
   const body = await response.text()
   expect(body).toContain('ریشه > زیرشاخه')
   expect(prismaMock.category.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 10_000 })
   )
})

it('exports notification metadata without OTPs or recipients', async () => {
   const response = await notificationsGet(
      request('notifications', '?channel=sms')
   )
   expect(response.status).toBe(200)
   expect(gate.permission).toHaveBeenCalledWith(
      expect.anything(),
      'settings',
      'read'
   )
   const select = prismaMock.capturedMessage.findMany.mock.calls[0]?.[0]?.select
   expect(select).not.toHaveProperty('body')
   expect(select).not.toHaveProperty('recipient')
   expect(await response.text()).toContain('کانال')
})
