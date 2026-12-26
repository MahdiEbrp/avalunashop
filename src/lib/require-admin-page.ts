import {
   type Level,
   type Section,
   hasPermission,
   highestRank,
} from '@/lib/permissions'
import { type AdminActor, adminActorById } from '@/lib/require-permission'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

const USER_ID_HEADER = 'x-user-id' as const
const USER_ROLE_HEADER = 'x-user-role' as const
const ADMIN_ROLE = 'admin' as const
const READ = 'read' as const

/**
 * The permission gate for admin *pages*, mirroring `requirePermission` for
 * admin routes.
 *
 * The proxy proves the caller holds a live admin token; it cannot read the
 * database, so it cannot know which sections that administrator may see.
 * Route handlers repeat the check through `requirePermission`, but a server
 * component has no `Request` to hand it — and for a long time most admin
 * pages simply rendered whatever Prisma returned. A `catalog` staffer could
 * read an order's customer address, the payments list and the audit log by
 * typing the URL, which is exactly what the section matrix in
 * `lib/permissions.ts` says they must not do. A hidden sidebar link is not a
 * permission.
 *
 * Identity comes from the headers the proxy stamps from the verified token
 * (and strips from public paths), the same trust boundary the API gate uses.
 * Roles, `isActive` and `isBanned` are then re-read from the database by
 * `adminActorById`, so a demotion, deactivation or ban closes the page on
 * the next request rather than at token expiry.
 *
 * Denial is `notFound()`, the answer the few pages that already guarded
 * themselves gave: a section this administrator was not hired for does not
 * exist for them, and a 404 leaks less than a 403 about what is behind it.
 */

/**
 * The signed-in administrator for this page render, or `null`.
 *
 * `null` covers every closed door alike — no proxy identity, a vanished or
 * deactivated/banned account, no recognised staff role, a database that
 * does not answer — because a page cannot act differently on any of them.
 */
export async function adminPageActor(): Promise<AdminActor | null> {
   const requestHeaders = await headers()
   if (requestHeaders.get(USER_ROLE_HEADER) !== ADMIN_ROLE) return null

   const id = requestHeaders.get(USER_ID_HEADER)
   if (!id) return null

   const actor = await adminActorById(id)
   if (!actor) return null

   /* Holding rows in `UserRole` is not enough on its own: an unknown role id
      grants nothing in the matrix, so it must not open the panel either. */
   return highestRank(actor.roles) > 0 ? actor : null
}

/**
 * Any live staff account, for the screens every role may see (the dashboard
 * home, the settings hub). Section data on those screens is still narrowed
 * per section by the page itself.
 */
export async function requireAdminPageActor(): Promise<AdminActor> {
   const actor = await adminPageActor()
   if (!actor) notFound()
   return actor
}

/**
 * The gate a section layout calls before any of its pages render:
 *
 * ```tsx
 * export default async function OrdersLayout({ children }) {
 *    await requireAdminPagePermission('orders')
 *    return children
 * }
 * ```
 *
 * Guarding in the section's `layout.tsx` rather than in each page means a
 * page added under the section tomorrow is guarded by construction — the
 * failure mode that produced this hole was a page that forgot.
 */
export async function requireAdminPagePermission(
   section: Section,
   level: Level = READ
): Promise<AdminActor> {
   const actor = await adminPageActor()
   if (!actor || !hasPermission(actor.roles, section, level)) notFound()
   return actor
}
