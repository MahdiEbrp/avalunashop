/**
 * `GET /api/admin/users/export` — the users CSV.
 *
 * Three things are worth pinning, and two of them are about what the file must
 * *not* contain:
 *
 * 1. The file is the filtered list, not the page. The heading in the UI says
 *    how many rows it will have; a `take` that inherited the table's page size
 *    would make that number a lie.
 * 2. No password material. The route selects fields explicitly, so this test
 *    asserts the select rather than trusting that nobody adds `passwordHash`
 *    later.
 * 3. The quota is consumed. An export is a `GET`, so the mutation limiter does
 *    not cover it, and a table-sized read on a shared database deserves a limit.
 */
import { GET } from '@/app/api/admin/users/export/route'

import { prismaMock as db } from '../support/db'
import {
   ADMIN,
   get,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

const consumeAll = vi.hoisted(() => vi.fn())
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/rate-limit', async (original) => ({
   ...(await original<typeof import('@/lib/rate-limit')>()),
   consumeAll,
   clientIp: () => '127.0.0.1',
}))

const customer = {
   id: 'u1',
   name: 'سارا',
   email: 's@example.com',
   phone: null,
   createdAt: new Date('2025-03-04T10:00:00Z'),
   isBanned: false,
   isEmailVerified: true,
   isPhoneVerified: false,
   isCustomer: true,
   _count: { orders: 3 },
   roles: [],
}

const administrator = {
   ...customer,
   id: 'o1',
   name: 'مریم',
   roles: [{ role: { id: 'owner', rank: 100 } }],
}

const call = (query = '') =>
   GET(get(ADMIN, `https://localhost/api/admin/users/export${query}`))

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   consumeAll.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 })
   mockUserReads(prismaMock, null)
   db.user.findMany.mockResolvedValue([customer, administrator])
   db.user.count.mockResolvedValue(2)
})

describe('GET /api/admin/users/export', () => {
   it('refuses a caller without the users section', async () => {
      const response = await GET(
         get({}, 'https://localhost/api/admin/users/export')
      )

      expect(response.status).toBe(403)
      expect(db.user.findMany).not.toHaveBeenCalled()
   })

   it('refuses once the quota is spent', async () => {
      consumeAll.mockResolvedValue({ allowed: false, retryAfterSeconds: 30 })

      const response = await call()

      expect(response.status).toBe(429)
      expect(db.user.findMany).not.toHaveBeenCalled()
   })

   it('exports every matching row, not the first page', async () => {
      await call('?type=customer')

      const args = db.user.findMany.mock.calls[0]?.[0] as {
         skip: number
         take: number
      }

      expect(args.skip).toBe(0)
      /* Above the table's 12, below the 5000 ceiling. */
      expect(args.take).toBe(5000)
   })

   it('filters with the same where the table uses', async () => {
      await call('?type=admin&q=مریم')

      const args = db.user.findMany.mock.calls[0]?.[0] as {
         where: { AND: unknown[] }
      }

      expect(args.where.AND).toHaveLength(2)
      expect(args.where.AND[1]).toEqual({ roles: { some: {} } })
      expect(JSON.stringify(args.where.AND[0])).toContain('مریم')
   })

   it('applies the seller boundary to count and rows', async () => {
      /* The gate reads the actor's roles from the user row; answer as a
         seller so the export must fold in the same scope as the list. */
      prismaMock.user.findUnique.mockImplementation((args: unknown) => {
         const select = (args as { select?: Record<string, unknown> })
            ?.select
         if (select && 'roles' in select)
            return Promise.resolve({
               id: 'seller-1',
               isActive: true,
               isBanned: false,
               roles: [{ roleId: 'seller' }],
            })
         return Promise.resolve(null)
      })

      const response = await GET(
         get(
            { 'X-USER-ID': 'seller-1', 'X-USER-ROLE': 'admin' },
            'https://localhost/api/admin/users/export'
         )
      )
      expect(response.status).toBe(200)

      const scope = {
         OR: [
            { id: 'seller-1' },
            {
               roles: {
                  none: { roleId: { in: ['owner', 'admin', 'seller'] } },
               },
            },
         ],
      }
      const countArgs = db.user.count.mock.calls[0]?.[0] as {
         where: { AND: unknown[] }
      }
      const findArgs = db.user.findMany.mock.calls[0]?.[0] as {
         where: { AND: unknown[] }
      }
      expect(countArgs.where.AND).toContainEqual(scope)
      expect(findArgs.where.AND).toContainEqual(scope)
   })

   it('never selects password or session material', async () => {
      await call()

      const select = (
         db.user.findMany.mock.calls[0]?.[0] as {
            select: Record<string, unknown>
         }
      ).select

      for (const forbiddenField of [
         'passwordHash',
         'passwordResetHash',
         'otpHash',
         'refreshToken',
      ]) {
         expect(select).not.toHaveProperty(forbiddenField)
      }
   })

   it('writes a BOM, a header row, and one row per user', async () => {
      const response = await call()
      /* `response.text()` strips the BOM as it decodes, so the bytes are the
         only honest way to assert it is there. */
      const bytes = new Uint8Array(await response.arrayBuffer())
      expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xEF, 0xBB, 0xBF])

      /* One read: the body stream cannot be consumed twice. */
      const body = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
      const lines = body.replace('\uFEFF', '').split('\r\n')
      expect(lines[0]).toBe(
         'شناسه کاربر,نام,ایمیل,شماره تماس,نوع حساب,وضعیت,تاریخ عضویت (شمسی),تعداد سفارش‌ها,نقش‌ها'
      )
      expect(lines).toHaveLength(3)
      expect(lines[1]).toContain('u1')
      expect(lines[1]).toContain('مشتری')
      expect(lines[1]).toContain('فعال')
      expect(lines[1]).toContain('1403/')
      expect(lines[1]).not.toMatch(/[۰-۹]/)
      expect(lines[2]).toContain('مدیر')
      expect(lines[2]).toContain('مالک')
   })

   it('keeps unknown role ids available in the localized roles column', async () => {
      db.user.findMany.mockResolvedValue([
         {
            ...administrator,
            roles: [{ role: { id: 'warehouse', rank: 1 } }],
         },
      ])

      const response = await call()

      expect(await response.text()).toContain('warehouse')
   })

   it('derives the status with banned first', async () => {
      db.user.findMany.mockResolvedValue([
         { ...customer, isBanned: true, isEmailVerified: false },
         {
            ...customer,
            id: 'u2',
            isEmailVerified: false,
            isPhoneVerified: false,
         },
      ])

      const response = await call()
      const body = await response.text()

      expect(body).toContain('مسدود')
      expect(body).toContain('تأییدنشده')
   })

   it('quotes a name containing a comma instead of shifting the columns', async () => {
      db.user.findMany.mockResolvedValue([{ ...customer, name: 'سارا, مدیر' }])

      const response = await call()
      const body = await response.text()

      expect(body).toContain('"سارا, مدیر"')
   })

   it('reports the total and the exported count in headers', async () => {
      db.user.count.mockResolvedValue(900)

      const response = await call()

      expect(response.headers.get('X-Total-Count')).toBe('900')
      expect(response.headers.get('X-Exported-Count')).toBe('2')
      expect(response.headers.get('Content-Disposition')).toMatch(
         /filename="users-\d{8}\.csv"/
      )
      expect(response.headers.get('X-Export-Truncated')).toBe('1')
   })

   it('answers 500 rather than an empty file when the query fails', async () => {
      db.user.findMany.mockRejectedValue(new Error('db down'))

      const response = await call()

      expect(response.status).toBe(500)
      await expect(response.json()).resolves.toEqual({
         message: 'EXPORT_FAILED',
      })
   })
})
