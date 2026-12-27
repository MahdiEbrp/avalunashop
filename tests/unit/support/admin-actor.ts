import { prismaMock } from './db'
import { setHeaders } from './headers'

/**
 * Admin pages re-read the actor and check the section matrix before they
 * query, so a page test has to arrive as a live administrator: the proxy's
 * identity headers plus the `User` row the guard reads roles from.
 */
export const ADMIN_ACTOR_ID = 'owner-1'

export const adminActor = (roleId = 'owner', id = ADMIN_ACTOR_ID) => ({
   id,
   isActive: true,
   isBanned: false,
   roles: [{ roleId }],
})

/** Sign the page test in as a live administrator with the given role. */
export function signInAsAdmin(roleId = 'owner', id = ADMIN_ACTOR_ID) {
   setHeaders({ 'x-user-id': id, 'x-user-role': 'admin' })
   prismaMock.user.findUnique.mockImplementation(
      (args: { where?: { id?: string } }) =>
         Promise.resolve(args?.where?.id === id ? adminActor(roleId, id) : null)
   )
   /* Pages that still read the viewer's roles through `rolesOf` for UI
      affordances (never for the gate) see the same administrator. */
   prismaMock.userRole.findMany.mockResolvedValue([{ roleId }])
}

/**
 * For pages that also look a user up by id (the user detail page): the
 * guard's actor lookup answers with the administrator, every other lookup
 * with the target row the test is about.
 */
export function mockUserLookup(target: unknown, roleId = 'owner') {
   prismaMock.user.findUnique.mockImplementation(
      (args: { where?: { id?: string } }) =>
         Promise.resolve(
            args?.where?.id === ADMIN_ACTOR_ID ? adminActor(roleId) : target
         )
   )
}
