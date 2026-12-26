import {
   adminPageActor,
   requireAdminPageActor,
   requireAdminPagePermission,
} from '@/lib/require-admin-page'

import { prismaMock } from '../support/db'
import { setHeaders } from '../support/headers'
import { NotFoundError } from '../support/navigation'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/navigation', () => import('../support/navigation'))

/**
 * The page gate is what stands between a valid admin token and a section
 * that administrator was not hired for. Before it existed, most admin pages
 * rendered whatever Prisma returned: a `catalog` staffer could read order
 * addresses, payments and the audit log by direct URL. Every case here is a
 * closed door except the ones the matrix in `lib/permissions.ts` opens.
 */

function staffWith(
   roleIds: string[],
   overrides: { isActive?: boolean; isBanned?: boolean } = {}
) {
   return {
      id: 'u1',
      isActive: overrides.isActive ?? true,
      isBanned: overrides.isBanned ?? false,
      roles: roleIds.map((roleId) => ({ roleId })),
   }
}

beforeEach(() => {
   vi.clearAllMocks()
   setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'u1' })
})

describe('requireAdminPagePermission', () => {
   it('answers the actor when the section is granted', async () => {
      prismaMock.user.findUnique.mockResolvedValue(staffWith(['sales']))

      await expect(requireAdminPagePermission('orders')).resolves.toEqual({
         id: 'u1',
         roles: ['sales'],
      })
   })

   it('hides orders from catalogue staff, who have no business reading addresses', async () => {
      prismaMock.user.findUnique.mockResolvedValue(staffWith(['catalog']))

      await expect(requireAdminPagePermission('orders')).rejects.toBeInstanceOf(
         NotFoundError
      )
      await expect(
         requireAdminPagePermission('payments')
      ).rejects.toBeInstanceOf(NotFoundError)
      await expect(requireAdminPagePermission('users')).rejects.toBeInstanceOf(
         NotFoundError
      )
   })

   it('lets catalogue staff into the catalogue sections', async () => {
      prismaMock.user.findUnique.mockResolvedValue(staffWith(['catalog']))

      await expect(requireAdminPagePermission('products')).resolves.toEqual({
         id: 'u1',
         roles: ['catalog'],
      })
      await expect(
         requireAdminPagePermission('attribute-groups')
      ).resolves.toBeDefined()
   })

   it('distinguishes read from write for support staff', async () => {
      prismaMock.user.findUnique.mockResolvedValue(staffWith(['support']))

      await expect(
         requireAdminPagePermission('users', 'read')
      ).resolves.toBeDefined()
      await expect(
         requireAdminPagePermission('users', 'write')
      ).rejects.toBeInstanceOf(NotFoundError)
   })

   it('keeps settings and captured notifications owner-only', async () => {
      prismaMock.user.findUnique.mockResolvedValue(staffWith(['admin']))
      await expect(
         requireAdminPagePermission('settings')
      ).rejects.toBeInstanceOf(NotFoundError)

      prismaMock.user.findUnique.mockResolvedValue(staffWith(['owner']))
      await expect(requireAdminPagePermission('settings')).resolves.toEqual({
         id: 'u1',
         roles: ['owner'],
      })
   })

   it('closes the page for a deactivated account even with a valid token', async () => {
      prismaMock.user.findUnique.mockResolvedValue(
         staffWith(['owner'], { isActive: false })
      )

      await expect(requireAdminPagePermission('orders')).rejects.toBeInstanceOf(
         NotFoundError
      )
   })

   it('closes the page for a banned account', async () => {
      prismaMock.user.findUnique.mockResolvedValue(
         staffWith(['admin'], { isBanned: true })
      )

      await expect(requireAdminPagePermission('orders')).rejects.toBeInstanceOf(
         NotFoundError
      )
   })

   it('answers not-found without proxy identity, and never asks the database', async () => {
      setHeaders({})

      await expect(requireAdminPagePermission('orders')).rejects.toBeInstanceOf(
         NotFoundError
      )
      expect(prismaMock.user.findUnique).not.toHaveBeenCalled()
   })

   it('does not trust an id header without the admin role header', async () => {
      setHeaders({ 'x-user-id': 'u1' })

      await expect(adminPageActor()).resolves.toBeNull()
      expect(prismaMock.user.findUnique).not.toHaveBeenCalled()
   })

   it('grants nothing to a role id the matrix does not know', async () => {
      prismaMock.user.findUnique.mockResolvedValue(staffWith(['superuser']))

      await expect(requireAdminPageActor()).rejects.toBeInstanceOf(
         NotFoundError
      )
   })

   it('treats a database failure as a closed door', async () => {
      prismaMock.user.findUnique.mockRejectedValue(new Error('offline'))

      await expect(requireAdminPagePermission('orders')).rejects.toBeInstanceOf(
         NotFoundError
      )
   })
})

describe('requireAdminPageActor', () => {
   it.each(['owner', 'admin', 'sales', 'catalog', 'support'])(
      'admits %s to the screens every staff role may see',
      async (role) => {
         prismaMock.user.findUnique.mockResolvedValue(staffWith([role]))

         await expect(requireAdminPageActor()).resolves.toEqual({
            id: 'u1',
            roles: [role],
         })
      }
   )
})
