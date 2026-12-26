import { POST as adminLogout } from '@/app/api/admin/auth/logout/route'
import { POST as refreshPOST } from '@/app/api/auth/refresh/route'
import { GET as sessionGET } from '@/app/api/auth/session/route'
import { signJWT } from '@/lib/jwt'
import {
   ADMIN_REFRESH_COOKIE,
   ADMIN_TOKEN_COOKIE,
   USER_REFRESH_COOKIE,
   USER_TOKEN_COOKIE,
} from '@/lib/session'
import { isSessionRevoked, registerRefreshToken } from '@/lib/session-store'
import { NextRequest } from 'next/server'

import { prismaMock, silenceConsole } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

const seller = {
   id: 'seller-1',
   name: 'فروشنده نمونه',
   email: 'seller@example.com',
   phone: null,
   isCustomer: false,
   isActive: true,
   isBanned: false,
   roles: [{ roleId: 'seller' }],
}

const customer = {
   id: 'customer-1',
   name: 'مشتری نمونه',
   email: 'buyer@example.com',
   phone: null,
   isCustomer: true,
   isActive: true,
   isBanned: false,
   roles: [],
}

function mockUsers() {
   prismaMock.user.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) => {
         if (where.id === seller.id) return Promise.resolve(seller)
         if (where.id === customer.id) return Promise.resolve(customer)
         return Promise.resolve(null)
      }
   )
}

beforeEach(() => {
   silenceConsole()
   mockUsers()
})

describe('unified session identity', () => {
   it('recognises an admin-only seller session without inventing a customer one', async () => {
      const adminToken = await signJWT(
         { sub: seller.id, role: 'admin' },
         { exp: '5m' }
      )

      const response = await sessionGET(
         new Request('http://localhost/api/auth/session', {
            headers: { cookie: `${ADMIN_TOKEN_COOKIE}=${adminToken}` },
         })
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         customer: null,
         admin: { id: seller.id, name: seller.name, roles: ['seller'] },
      })
   })

   it('reports both doors when both sessions are live', async () => {
      const [userToken, adminToken] = await Promise.all([
         signJWT({ sub: customer.id, role: 'user' }, { exp: '5m' }),
         signJWT({ sub: seller.id, role: 'admin' }, { exp: '5m' }),
      ])

      const response = await sessionGET(
         new Request('http://localhost/api/auth/session', {
            headers: {
               cookie: `${USER_TOKEN_COOKIE}=${userToken}; ${ADMIN_TOKEN_COOKIE}=${adminToken}`,
            },
         })
      )

      await expect(response.json()).resolves.toMatchObject({
         customer: { id: customer.id },
         admin: { id: seller.id },
      })
   })

   it('stops presenting a demoted staffer as signed in to the panel', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
         ...seller,
         roles: [],
      })
      const adminToken = await signJWT(
         { sub: seller.id, role: 'admin' },
         { exp: '5m' }
      )

      const response = await sessionGET(
         new Request('http://localhost/api/auth/session', {
            headers: { cookie: `${ADMIN_TOKEN_COOKIE}=${adminToken}` },
         })
      )

      await expect(response.json()).resolves.toEqual({
         customer: null,
         admin: null,
      })
   })

   it('refreshes exactly the namespace the client names', async () => {
      const userRefresh = await signJWT(
         { sub: customer.id, role: 'user', type: 'refresh' },
         { exp: '7d', jti: 'unified-user-refresh' }
      )
      const adminRefresh = await signJWT(
         { sub: seller.id, role: 'admin', type: 'refresh' },
         { exp: '7d', jti: 'unified-admin-refresh' }
      )
      await registerRefreshToken(
         'unified-user-refresh',
         { sub: customer.id, role: 'user' },
         600
      )
      await registerRefreshToken(
         'unified-admin-refresh',
         { sub: seller.id, role: 'admin' },
         600
      )

      const response = await refreshPOST(
         new NextRequest('http://localhost/api/admin/auth/refresh', {
            method: 'POST',
            headers: {
               'content-type': 'application/json',
               cookie: [
                  `${USER_REFRESH_COOKIE}=${userRefresh}`,
                  `${ADMIN_REFRESH_COOKIE}=${adminRefresh}`,
                  /* Both access cookies present: the old heuristic would
                     have rotated the customer session. */
                  `${USER_TOKEN_COOKIE}=present`,
                  `${ADMIN_TOKEN_COOKIE}=present`,
               ].join('; '),
            },
            body: JSON.stringify({ role: 'admin' }),
         })
      )

      expect(response.status).toBe(200)
      const cookies = response.headers.getSetCookie().join('\n')
      expect(cookies).toContain(`${ADMIN_TOKEN_COOKIE}=`)
      expect(cookies).toContain('Path=/api/admin/auth')
      expect(
         cookies
            .split('\n')
            .some((cookie) => cookie.startsWith(`${USER_TOKEN_COOKIE}=`))
      ).toBe(false)
   })

   it('admin logout revokes only the admin namespace', async () => {
      const userToken = await signJWT(
         { sub: customer.id, role: 'user' },
         { exp: '5m', jti: 'unified-customer-access' }
      )
      const adminToken = await signJWT(
         { sub: seller.id, role: 'admin' },
         { exp: '5m', jti: 'unified-admin-access' }
      )

      const response = await adminLogout(
         new NextRequest('http://localhost/api/admin/auth/logout', {
            method: 'POST',
            headers: {
               cookie: `${USER_TOKEN_COOKIE}=${userToken}; ${ADMIN_TOKEN_COOKIE}=${adminToken}`,
            },
         })
      )

      expect(response.status).toBe(200)
      await expect(
         isSessionRevoked({
            sub: seller.id,
            role: 'admin',
            jti: 'unified-admin-access',
         })
      ).resolves.toBe(true)
      await expect(
         isSessionRevoked({
            sub: customer.id,
            role: 'user',
            jti: 'unified-customer-access',
         })
      ).resolves.toBe(false)
   })
})
