/**
 * Customer username + password door: login, register, change.
 *
 * The assertions that matter are the separations: the customer password
 * lives in `customerPasswordHash` (never the admin `passwordHash`), a
 * non-customer / banned / inactive row answers exactly like a wrong
 * password, and the policy switches gate each endpoint the way the panel
 * promises — signup off still lets an existing customer sign in.
 */
import { POST as changePassword } from '@/app/api/auth/password/change/route'
import { POST as login } from '@/app/api/auth/password/login/route'
import { POST as register } from '@/app/api/auth/password/register/route'
import { defaultAuthPolicy } from '@/lib/auth-policy'
import { hashPassword } from '@/lib/password'
import { USER_TOKEN_COOKIE } from '@/lib/session'
import { NextRequest } from 'next/server'

import { prismaMock, silenceConsole } from './helpers'

const revokeSubjectSessions = vi.hoisted(() => vi.fn())

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/session-store', async (original) => ({
   ...(await original<typeof import('@/lib/session-store')>()),
   revokeSubjectSessions,
}))

const PASSWORD = 'a long customer password'
const NEW_PASSWORD = 'an even longer new password'

let ipCounter = 0
function nextIp() {
   ipCounter += 1
   return `198.19.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`
}

function request(
   path: string,
   body: unknown,
   headers: Record<string, string> = {}
) {
   return new NextRequest(`http://localhost${path}`, {
      method: 'POST',
      headers: {
         'content-type': 'application/json',
         'x-forwarded-for': nextIp(),
         ...headers,
      },
      body: JSON.stringify(body),
   })
}

const CUSTOMER = { 'X-USER-ID': 'cust-1', 'X-USER-ROLE': 'user' }

async function customerRow(overrides: Record<string, unknown> = {}) {
   return {
      id: 'cust-1',
      username: 'sara.shop',
      customerPasswordHash: await hashPassword(PASSWORD),
      isCustomer: true,
      isActive: true,
      isBanned: false,
      ...overrides,
   }
}

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   prismaMock.storeSetting.findUnique.mockResolvedValue(null)
   prismaMock.user.findUnique.mockResolvedValue(null)
   prismaMock.user.create.mockResolvedValue({ id: 'cust-new' })
   prismaMock.user.update.mockImplementation((args: unknown) => {
      const data = (args as { data: Record<string, unknown> }).data
      return Promise.resolve({
         username: data.username ?? 'sara.shop',
         customerPasswordHash: data.customerPasswordHash ?? 'hash',
      })
   })
})

describe('POST /api/auth/password/login', () => {
   it('signs a customer in with a user session, normalising the username', async () => {
      prismaMock.user.findUnique.mockResolvedValue(await customerRow())

      const response = await login(
         request('/api/auth/password/login', {
            username: '  Sara.Shop ',
            password: PASSWORD,
            cart: { items: [] },
         })
      )

      expect(response.status).toBe(200)
      expect(response.cookies.get(USER_TOKEN_COOKIE)?.httpOnly).toBe(true)
      expect(prismaMock.user.findUnique).toHaveBeenCalledWith(
         expect.objectContaining({ where: { username: 'sara.shop' } })
      )
      /* The admin column is never even selected on this door. */
      const select = prismaMock.user.findUnique.mock.calls[0][0].select
      expect(select).not.toHaveProperty('passwordHash')
   })

   it.each([
      ['wrong password', {}, 'wrong-password'],
      ['unknown username', null, PASSWORD],
      ['no customer password', { customerPasswordHash: null }, PASSWORD],
      ['non-customer account', { isCustomer: false }, PASSWORD],
      ['inactive account', { isActive: false }, PASSWORD],
      ['banned account', { isBanned: true }, PASSWORD],
   ])('answers one uniform 401 for %s', async (_name, overrides, password) => {
      prismaMock.user.findUnique.mockResolvedValue(
         overrides === null ? null : await customerRow(overrides)
      )

      const response = await login(
         request('/api/auth/password/login', {
            username: 'sara.shop',
            password,
         })
      )

      expect(response.status).toBe(401)
      await expect(response.json()).resolves.toMatchObject({
         message: 'INVALID CREDENTIALS',
      })
      expect(response.cookies.get(USER_TOKEN_COOKIE)).toBeUndefined()
   })

   it('is refused when the username door is switched off', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         ...defaultAuthPolicy,
         usernameLoginEnabled: false,
      })
      prismaMock.user.findUnique.mockResolvedValue(await customerRow())

      const response = await login(
         request('/api/auth/password/login', {
            username: 'sara.shop',
            password: PASSWORD,
         })
      )

      expect(response.status).toBe(403)
      await expect(response.json()).resolves.toMatchObject({
         code: 'AUTH_DISABLED',
      })
   })

   it('still signs an existing customer in when signup is off', async () => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         ...defaultAuthPolicy,
         signupEnabled: false,
      })
      prismaMock.user.findUnique.mockResolvedValue(await customerRow())

      const response = await login(
         request('/api/auth/password/login', {
            username: 'sara.shop',
            password: PASSWORD,
         })
      )

      expect(response.status).toBe(200)
   })
})

const registerBody = (overrides: Record<string, unknown> = {}) => ({
   username: 'Sara.Shop',
   password: PASSWORD,
   confirmPassword: PASSWORD,
   name: 'سارا',
   cart: { items: [] },
   ...overrides,
})

describe('POST /api/auth/password/register', () => {
   const body = registerBody

   it('creates a pure customer and signs them in', async () => {
      const response = await register(
         request('/api/auth/password/register', body())
      )

      expect(response.status).toBe(200)
      expect(response.cookies.get(USER_TOKEN_COOKIE)).toBeDefined()
      const { data } = prismaMock.user.create.mock.calls[0][0]
      expect(data.username).toBe('sara.shop')
      expect(data.isCustomer).toBe(true)
      expect(data).not.toHaveProperty('passwordHash')
      expect(data).not.toHaveProperty('roles')
      expect(data.customerPasswordHash).toMatch(/^\$argon2/)
      expect(data.customerPasswordHash).not.toContain(PASSWORD)
   })

   it('answers 409 with a Persian message for a taken username', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'other' })

      const response = await register(
         request('/api/auth/password/register', body())
      )

      expect(response.status).toBe(409)
      const payload = await response.json()
      expect(payload.code).toBe('USERNAME_TAKEN')
      expect(payload.message).toContain('نام کاربری')
      expect(prismaMock.user.create).not.toHaveBeenCalled()
   })

   it.each([
      ['weak password', { password: 'short', confirmPassword: 'short' }],
      ['mismatched confirmation', { confirmPassword: NEW_PASSWORD }],
      ['invalid username', { username: 'نام کاربری' }],
      ['too-short username', { username: 'ab' }],
   ])('answers 400 for %s', async (_name, overrides) => {
      const response = await register(
         request('/api/auth/password/register', body(overrides))
      )

      expect(response.status).toBe(400)
      expect(prismaMock.user.create).not.toHaveBeenCalled()
   })

   it.each([
      ['signup off', { signupEnabled: false }],
      ['username door off', { usernameLoginEnabled: false }],
      ['login off', { loginEnabled: false }],
   ])('is refused with 403 when %s', async (_name, policy) => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         ...defaultAuthPolicy,
         ...policy,
      })

      const response = await register(
         request('/api/auth/password/register', body())
      )

      expect(response.status).toBe(403)
      expect(prismaMock.user.create).not.toHaveBeenCalled()
   })
})

describe('POST /api/auth/password/change', () => {
   it('requires a customer session, not an admin one', async () => {
      const anonymous = await changePassword(
         request('/api/auth/password/change', { username: 'sara.shop' })
      )
      expect(anonymous.status).toBe(401)

      const admin = await changePassword(
         request(
            '/api/auth/password/change',
            { username: 'sara.shop' },
            { 'X-USER-ID': 'owner-1', 'X-USER-ROLE': 'admin' }
         )
      )
      expect(admin.status).toBe(401)
   })

   it('lets an OTP customer set a first username + password', async () => {
      prismaMock.user.findUnique.mockImplementation((args: unknown) => {
         const where = (args as { where: Record<string, unknown> }).where
         if ('username' in where) return Promise.resolve(null)
         return Promise.resolve({
            id: 'cust-1',
            username: null,
            customerPasswordHash: null,
            isCustomer: true,
            isActive: true,
            isBanned: false,
         })
      })

      const response = await changePassword(
         request(
            '/api/auth/password/change',
            {
               username: 'Sara.Shop',
               newPassword: PASSWORD,
               confirmPassword: PASSWORD,
            },
            CUSTOMER
         )
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         username: 'sara.shop',
         hasCustomerPassword: true,
         sessionsRevoked: true,
      })
      const { data } = prismaMock.user.update.mock.calls[0][0]
      expect(data.username).toBe('sara.shop')
      expect(data.customerPasswordHash).toMatch(/^\$argon2/)
      expect(revokeSubjectSessions).toHaveBeenCalledWith('user', 'cust-1')
   })

   it('refuses a wrong current password before writing', async () => {
      prismaMock.user.findUnique.mockResolvedValue(await customerRow())

      const response = await changePassword(
         request(
            '/api/auth/password/change',
            {
               currentPassword: 'not-the-password',
               newPassword: NEW_PASSWORD,
               confirmPassword: NEW_PASSWORD,
            },
            CUSTOMER
         )
      )

      expect(response.status).toBe(403)
      await expect(response.json()).resolves.toMatchObject({
         code: 'CURRENT_PASSWORD_WRONG',
      })
      expect(prismaMock.user.update).not.toHaveBeenCalled()
   })

   it('changes the password with the current one and revokes sessions', async () => {
      prismaMock.user.findUnique.mockResolvedValue(await customerRow())

      const response = await changePassword(
         request(
            '/api/auth/password/change',
            {
               currentPassword: PASSWORD,
               newPassword: NEW_PASSWORD,
               confirmPassword: NEW_PASSWORD,
            },
            CUSTOMER
         )
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         sessionsRevoked: true,
      })
      expect(revokeSubjectSessions).toHaveBeenCalledWith('user', 'cust-1')
   })

   it('changes only the username without revoking sessions', async () => {
      prismaMock.user.findUnique.mockImplementation((args: unknown) => {
         const where = (args as { where: Record<string, unknown> }).where
         if ('username' in where) return Promise.resolve(null)
         return customerRow()
      })

      const response = await changePassword(
         request(
            '/api/auth/password/change',
            { username: 'sara.new' },
            CUSTOMER
         )
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         username: 'sara.new',
         sessionsRevoked: false,
      })
      expect(revokeSubjectSessions).not.toHaveBeenCalled()
   })

   it('answers 409 when the new username belongs to someone else', async () => {
      prismaMock.user.findUnique.mockImplementation((args: unknown) => {
         const where = (args as { where: Record<string, unknown> }).where
         if ('username' in where) return Promise.resolve({ id: 'other' })
         return customerRow()
      })

      const response = await changePassword(
         request(
            '/api/auth/password/change',
            { username: 'taken.name' },
            CUSTOMER
         )
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toMatchObject({
         code: 'USERNAME_TAKEN',
      })
      expect(prismaMock.user.update).not.toHaveBeenCalled()
   })
})
