/**
 * Contact changes on staff accounts are credential changes.
 *
 * `PATCH /api/admin/users/[userId]` used to let any `users:write` holder —
 * an `admin` — rewrite the owner's email or phone. The next OTP or
 * password-reset mail then went to the attacker's mailbox, and with it a
 * full owner session including `settings`, the one section `admin` is
 * denied. These cases pin the rank rule that closes that chain while
 * keeping ordinary edits (customers, lower-ranked staff, your own account,
 * a form resubmitting the stored address) working.
 */
import { PATCH } from '@/app/api/admin/users/[userId]/route'
import { revokeSubjectSessions } from '@/lib/session-store'

import { call, json, prismaMock, silenceConsole } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/session-store', () => ({ revokeSubjectSessions: vi.fn() }))

const tx = {
   user: { update: vi.fn() },
   auditLog: { create: vi.fn() },
}

const BEFORE = {
   name: 'Target',
   email: 'target@example.com',
   phone: '09120000000',
   isBanned: false,
}

function setup(options: {
   actorId?: string
   actorRoles?: string[]
   targetRoles?: string[]
   primaryOwnerId?: string | null
}) {
   const {
      actorId = 'admin-1',
      actorRoles = ['admin'],
      targetRoles = ['owner'],
      primaryOwnerId = null,
   } = options

   prismaMock.user.findUnique.mockImplementation((args: unknown) => {
      const select = (args as { select?: Record<string, unknown> } | undefined)
         ?.select
      if (select && 'roles' in select)
         return Promise.resolve({
            id: actorId,
            isActive: true,
            isBanned: false,
            roles: actorRoles.map((roleId) => ({ roleId })),
         })
      if (select && 'isBanned' in select) return Promise.resolve({ ...BEFORE })
      return Promise.resolve({ id: 'u-target' })
   })
   prismaMock.userRole.findMany.mockResolvedValue(
      targetRoles.map((roleId) => ({ roleId }))
   )
   prismaMock.installationState.findUnique.mockResolvedValue({
      primaryOwnerId,
   })
   return { 'X-USER-ID': actorId, 'X-USER-ROLE': 'admin' }
}

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   prismaMock.$transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)
   )
   tx.user.update.mockResolvedValue({
      id: 'u-target',
      name: BEFORE.name,
      email: 'new@example.com',
      phone: BEFORE.phone,
      isBanned: false,
   })
   tx.auditLog.create.mockResolvedValue({ id: 'log1' })
})

describe('changing staff contact details', () => {
   it('refuses an admin re-pointing the owner email at another mailbox', async () => {
      const headers = setup({ targetRoles: ['owner'] })

      const response = await PATCH(
         json({ email: 'attacker@example.com' }, headers),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(403)
      await expect(response.json()).resolves.toEqual(
         expect.objectContaining({ message: 'RANK_TOO_HIGH' })
      )
      expect(tx.user.update).not.toHaveBeenCalled()
   })

   it('refuses an admin changing the owner phone, the other OTP door', async () => {
      const headers = setup({ targetRoles: ['owner'] })

      const response = await PATCH(
         json({ phone: '09129999999' }, headers),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(403)
      expect(tx.user.update).not.toHaveBeenCalled()
   })

   it('refuses a peer-rank contact change, admin on admin', async () => {
      const headers = setup({ targetRoles: ['admin'] })

      const response = await PATCH(
         json({ email: 'attacker@example.com' }, headers),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(403)
      expect(tx.user.update).not.toHaveBeenCalled()
   })

   it('refuses anyone but the primary owner changing their contact details', async () => {
      /* Even a second owner: the primary owner is immutable to everyone
         else, whatever the role table currently says about either account. */
      const headers = setup({
         actorId: 'owner-2',
         actorRoles: ['owner'],
         targetRoles: ['owner'],
         primaryOwnerId: 'u-target',
      })

      const response = await PATCH(
         json({ email: 'attacker@example.com' }, headers),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(403)
      await expect(response.json()).resolves.toEqual(
         expect.objectContaining({ message: 'PRIMARY_OWNER_IMMUTABLE' })
      )
      expect(tx.user.update).not.toHaveBeenCalled()
   })

   it('lets the owner change their own contact details', async () => {
      const headers = setup({
         actorId: 'u-target',
         actorRoles: ['owner'],
         targetRoles: ['owner'],
         primaryOwnerId: 'u-target',
      })

      const response = await PATCH(
         json({ email: 'new@example.com' }, headers),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(200)
      expect(tx.user.update).toHaveBeenCalled()
   })

   it('still lets an admin edit a lower-ranked staffer and a customer', async () => {
      const headers = setup({ targetRoles: ['support'] })
      const staff = await PATCH(
         json({ email: 'new@example.com' }, headers),
         call({ userId: 'u-target' })
      )
      expect(staff.status).toBe(200)

      setup({ targetRoles: [] })
      const customer = await PATCH(
         json({ email: 'new@example.com' }, headers),
         call({ userId: 'u-target' })
      )
      expect(customer.status).toBe(200)
   })

   it('does not refuse a form resubmitting the stored address', async () => {
      /* Renaming the owner while the form carries their current email is
         ordinary work; only an actual change is a credential change. */
      const headers = setup({
         targetRoles: ['owner'],
         primaryOwnerId: 'u-target',
      })

      const response = await PATCH(
         json({ name: 'Renamed', email: BEFORE.email }, headers),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(200)
      expect(tx.user.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.not.objectContaining({ otpHash: null }),
         })
      )
   })

   it('clears pending codes and revokes both session namespaces on change', async () => {
      const headers = setup({ targetRoles: ['support'] })

      const response = await PATCH(
         json({ email: 'new@example.com', phone: '09121111111' }, headers),
         call({ userId: 'u-target' })
      )

      expect(response.status).toBe(200)
      expect(tx.user.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               email: 'new@example.com',
               otpHash: null,
               otpExpiresAt: null,
               otpAttempts: 0,
               passwordResetHash: null,
               passwordResetExpiresAt: null,
               isEmailVerified: false,
               isPhoneVerified: false,
            }),
         })
      )
      /* Admin and storefront sessions alike: the old contact details must
         not keep either door open. */
      expect(revokeSubjectSessions).toHaveBeenCalledWith('admin', 'u-target')
      expect(revokeSubjectSessions).toHaveBeenCalledWith('user', 'u-target')
   })
})
