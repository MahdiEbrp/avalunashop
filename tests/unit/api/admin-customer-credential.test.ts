/**
 * Admin panel setting a customer's username + customer password.
 *
 * Create may mint a pure username customer (no email, phone or roles);
 * edit may set or reset the credential on a customer account only, blank
 * means unchanged, and the hash never comes back in a response.
 */
import {
   GET as settingsGET,
   PUT as settingsPUT,
} from '@/app/api/admin/settings/route'
import { PATCH } from '@/app/api/admin/users/[userId]/route'
import { POST as createUser } from '@/app/api/admin/users/route'

import { ADMIN, call, get, json, prismaMock, silenceConsole } from './helpers'

const consumeAll = vi.hoisted(() => vi.fn())
const revokeSubjectSessions = vi.hoisted(() => vi.fn())

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/session-store', () => ({ revokeSubjectSessions }))
vi.mock('@/lib/rate-limit', async (original) => ({
   ...(await original<typeof import('@/lib/rate-limit')>()),
   consumeAll,
   clientIp: () => '127.0.0.1',
}))

const tx = {
   user: { create: vi.fn(), update: vi.fn() },
   address: { create: vi.fn() },
   auditLog: { create: vi.fn() },
   storeSetting: { findUnique: vi.fn(), upsert: vi.fn() },
}

const BEFORE = {
   name: 'سارا',
   email: 'sara@example.com',
   phone: '09121234567',
   username: null,
   isCustomer: true,
   isBanned: false,
}

/** The permission gate reads `roles`; every other read is the route's. */
function gateAnd(answers: (args: never) => unknown) {
   prismaMock.user.findUnique.mockImplementation((args: unknown) => {
      const select = (args as { select?: Record<string, unknown> } | undefined)
         ?.select
      if (select && 'roles' in select)
         return Promise.resolve({
            id: 'owner-1',
            isActive: true,
            roles: [{ roleId: 'owner' }],
         })
      return Promise.resolve(answers(args as never))
   })
}

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   consumeAll.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 })
   prismaMock.$transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)
   )
   tx.user.create.mockResolvedValue({
      id: 'u-new',
      name: 'سارا',
      email: null,
      phone: null,
      username: 'sara.shop',
      isCustomer: true,
      createdAt: new Date('2026-01-01'),
   })
   tx.user.update.mockResolvedValue({
      id: 'u-target',
      ...BEFORE,
      username: 'sara.shop',
   })
   tx.auditLog.create.mockResolvedValue({ id: 'log1' })
   prismaMock.userRole.findMany.mockResolvedValue([])
   prismaMock.installationState.findUnique.mockResolvedValue({
      primaryOwnerId: null,
   })
   gateAnd(() => null)
})

describe('POST /api/admin/users with a customer credential', () => {
   it('creates a pure username customer with no contact detail or role', async () => {
      const response = await createUser(
         json(
            {
               name: 'سارا',
               username: 'Sara.Shop',
               customerPassword: 'a long customer password',
            },
            ADMIN
         )
      )

      expect(response.status).toBe(201)
      const payload = await response.json()
      expect(payload.username).toBe('sara.shop')
      expect(payload).not.toHaveProperty('customerPasswordHash')
      const { data } = tx.user.create.mock.calls[0][0]
      expect(data.username).toBe('sara.shop')
      expect(data.email).toBeNull()
      expect(data.phone).toBeNull()
      expect(data.isCustomer).toBe(true)
      expect(data.customerPasswordHash).toMatch(/^\$argon2/)
      expect(data).not.toHaveProperty('passwordHash')
      expect(data).not.toHaveProperty('roles')
   })

   it('answers 409 USERNAME_TAKEN for a username already in use', async () => {
      gateAnd((args: { where: Record<string, unknown> }) =>
         'username' in args.where ? { id: 'other' } : null
      )

      const response = await createUser(
         json(
            {
               name: 'سارا',
               email: 'sara@example.com',
               username: 'sara.shop',
               customerPassword: 'a long customer password',
            },
            ADMIN
         )
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toMatchObject({
         message: 'USERNAME_TAKEN',
      })
      expect(tx.user.create).not.toHaveBeenCalled()
   })

   it.each([
      [
         'a weak customer password',
         { username: 'sara.shop', customerPassword: 'short' },
      ],
      [
         'a customer password with no username',
         { customerPassword: 'a long customer password' },
      ],
      ['a username with no way in', { username: 'sara.shop' }],
      [
         'an invalid username',
         { username: 'نام', customerPassword: 'a long customer password' },
      ],
   ])('answers 400 for %s', async (_name, credential) => {
      const response = await createUser(
         json({ name: 'سارا', ...credential }, ADMIN)
      )

      expect(response.status).toBe(400)
      expect(tx.user.create).not.toHaveBeenCalled()
   })
})

function setupPatch(before: Record<string, unknown> = BEFORE) {
   gateAnd((args: { where: Record<string, unknown>; select?: object }) => {
      if ('username' in args.where) return null
      if (args.select && 'isBanned' in args.select) return { ...before }
      return { id: 'u-target' }
   })
}

describe('PATCH /api/admin/users/[userId] customer credential', () => {
   it('sets username + customer password and revokes customer sessions', async () => {
      setupPatch()

      const response = await PATCH(
         json(
            {
               name: 'سارا',
               email: 'sara@example.com',
               phone: '09121234567',
               username: 'Sara.Shop',
               customerPassword: 'a long customer password',
            },
            ADMIN
         ),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(200)
      const payload = await response.json()
      expect(payload).not.toHaveProperty('customerPasswordHash')
      const { data } = tx.user.update.mock.calls[0][0]
      expect(data.username).toBe('sara.shop')
      expect(data.customerPasswordHash).toMatch(/^\$argon2/)
      expect(data).not.toHaveProperty('customerPassword')
      expect(data).not.toHaveProperty('passwordHash')
      expect(revokeSubjectSessions).toHaveBeenCalledWith('user', 'u-target')
   })

   it('leaves the credential unchanged when the fields are blank', async () => {
      setupPatch({ ...BEFORE, username: 'sara.shop' })

      const response = await PATCH(
         json(
            {
               name: 'سارا',
               email: 'sara@example.com',
               phone: '09121234567',
               username: 'sara.shop',
               customerPassword: '',
            },
            ADMIN
         ),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(200)
      const { data } = tx.user.update.mock.calls[0][0]
      expect(data).not.toHaveProperty('customerPasswordHash')
      expect(revokeSubjectSessions).not.toHaveBeenCalled()
   })

   it('refuses to mint a customer credential on a staff account', async () => {
      setupPatch({ ...BEFORE, isCustomer: false })

      const response = await PATCH(
         json(
            {
               name: 'سارا',
               username: 'sara.shop',
               customerPassword: 'a long customer password',
            },
            ADMIN
         ),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(400)
      await expect(response.json()).resolves.toMatchObject({
         message: 'NOT_A_CUSTOMER',
      })
      expect(tx.user.update).not.toHaveBeenCalled()
   })

   it('answers 409 USERNAME_TAKEN on edit', async () => {
      gateAnd((args: { where: Record<string, unknown>; select?: object }) => {
         if ('username' in args.where) return { id: 'other' }
         if (args.select && 'isBanned' in args.select) return { ...BEFORE }
         return { id: 'u-target' }
      })

      const response = await PATCH(
         json({ name: 'سارا', username: 'taken.name' }, ADMIN),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toMatchObject({
         message: 'USERNAME_TAKEN',
      })
      expect(tx.user.update).not.toHaveBeenCalled()
   })
})

describe('admin settings username login toggle', () => {
   it('publishes and saves usernameLoginEnabled', async () => {
      prismaMock.storeSetting.upsert.mockResolvedValue({
         currency: 'IRT',
         loginEnabled: true,
         signupEnabled: true,
         emailLoginEnabled: true,
         phoneLoginEnabled: true,
         usernameLoginEnabled: false,
         authBlockedMessage: 'بسته',
      })
      /* GET batches its counts as an array transaction; PUT runs a
         callback transaction that reads the previous row for the audit
         diff, then upserts through tx. */
      prismaMock.$transaction.mockImplementation((arg: unknown) =>
         typeof arg === 'function'
            ? (arg as (client: typeof tx) => Promise<unknown>)(tx)
            : Promise.resolve([0, 0])
      )
      tx.storeSetting.findUnique.mockResolvedValue({
         usernameLoginEnabled: false,
      })
      tx.storeSetting.upsert.mockResolvedValue({
         usernameLoginEnabled: true,
      })
      prismaMock.taxRate.count.mockResolvedValue(0)
      prismaMock.paymentProvider.count.mockResolvedValue(0)
      /* The settings gate reads the actor's roles through findUnique. */
      gateAnd(() => null)

      const read = await settingsGET(get(ADMIN))
      expect(read.status).toBe(200)
      await expect(read.json()).resolves.toMatchObject({
         usernameLoginEnabled: false,
      })

      const saved = await settingsPUT(
         json({ usernameLoginEnabled: true }, ADMIN)
      )
      expect(saved.status).toBe(200)
      expect(tx.storeSetting.upsert).toHaveBeenCalledWith(
         expect.objectContaining({
            update: { usernameLoginEnabled: true },
         })
      )
   })
})
