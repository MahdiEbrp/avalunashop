import { GET } from '@/app/api/admin/banners/export/route'

import { prismaMock } from './helpers'

const gate = vi.hoisted(() => ({ permission: vi.fn(), consume: vi.fn() }))
vi.mock('@/lib/require-permission', () => ({
   requirePermission: gate.permission,
   forbidden: () => new Response(null, { status: 403 }),
}))
vi.mock('@/lib/rate-limit', () => ({
   consumeAll: gate.consume,
   limitKey: () => 'banners-export',
   clientIp: () => '127.0.0.1',
   ADMIN_WRITE_POLICY: {},
   tooManyRequests: () => new Response(null, { status: 429 }),
}))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const request = (query = '') =>
   new Request(`http://localhost/api/admin/banners/export${query}`)

beforeEach(() => {
   vi.clearAllMocks()
   gate.permission.mockResolvedValue({ id: 'owner-1', roles: ['owner'] })
   gate.consume.mockResolvedValue({ allowed: true })
   prismaMock.banner.count.mockResolvedValue(1)
   prismaMock.banner.findMany.mockResolvedValue([
      {
         id: 'b1',
         label: '=1+1',
         categories: [{ title: 'كتاب' }],
         isActive: true,
         sortOrder: 2,
         createdAt: new Date('2026-01-01T00:00:00Z'),
      },
   ])
})

describe('banners export', () => {
   it('rejects unauthorised, rate-limited, and invalid-format requests', async () => {
      gate.permission.mockResolvedValueOnce(null)
      const denied = await GET(request())
      expect(denied.status).toBe(403)
      const invalid = await GET(request('?format=pdf'))
      expect(invalid.status).toBe(400)
      gate.consume.mockResolvedValueOnce({ allowed: false })
      const limited = await GET(request())
      expect(limited.status).toBe(429)
   })

   it('uses the list filter across all pages and exports safe Persian cells', async () => {
      const response = await GET(
         request('?q=حراج&status=active&page=4&format=csv-semicolon')
      )
      expect(response.status).toBe(200)
      /* «فعال» is isActive plus the live display window, and the search
         term expands to its Persian/Arabic spelling variants. */
      expect(prismaMock.banner.count).toHaveBeenCalledWith({
         where: expect.objectContaining({
            isActive: true,
            OR: expect.arrayContaining([
               { label: { contains: 'حراج', mode: 'insensitive' } },
            ]),
            AND: expect.arrayContaining([
               expect.objectContaining({
                  OR: expect.arrayContaining([{ startsAt: null }]),
               }),
               expect.objectContaining({
                  OR: expect.arrayContaining([{ endsAt: null }]),
               }),
            ]),
         }),
      })
      expect(prismaMock.banner.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            take: 5000,
            where: expect.objectContaining({ isActive: true }),
         })
      )
      expect(response.headers.get('X-Exported-Count')).toBe('1')
      const bytes = new Uint8Array(await response.arrayBuffer())
      expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xEF, 0xBB, 0xBF])
      const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
      expect(text).toContain('شناسه;عنوان;وضعیت;دسته‌بندی‌ها;ترتیب')
      expect(text).toContain("'=1+1")
      expect(text).toContain('کتاب')
   })
})
