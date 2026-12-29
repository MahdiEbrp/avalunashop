import {
   type Level,
   type Section,
   hasPermission,
   highestRank,
} from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { getErrorResponse } from '@/lib/utils'

const USER_ROLE_HEADER = 'X-USER-ROLE' as const
const ADMIN_ROLE = 'admin' as const
const USER_ID_HEADER = 'X-USER-ID' as const
const HTTP_STATUS_403 = 403
const CONTRACT_FORBIDDEN = 'FORBIDDEN' as const

/**
 * The permission gate for admin routes.
 *
 * It replaces `adminId(req)` at every call site that touches a section, and it
 * is deliberately *not* a pure header check: the JWT carries `sub` and
 * `role: 'admin' | 'user'` only, never the organisation roles. That is on
 * purpose — a role baked into a token is a role that keeps working for the rest
 * of the token's lifetime after someone is demoted. The cost is one indexed read
 * per guarded request: `UserRole` is keyed on `userId`, so it is a single
 * primary-key lookup, not a join over the table.
 *
 * `proxy.ts` cannot do this. It runs on the edge for every request and must not
 * read the database, so it stays what it is: proof that the caller holds a live
 * admin token. Whether that administrator may touch *this* section is decided
 * here.
 *
 * ## Why it fails closed
 *
 * Every `null` below returns 403. An unknown role id, a user with no roles, a
 * database that does not answer — none of them is "probably fine". There are
 * forty admin routes; the one that forgets to call this is the bug the test
 * suite catches, but the one that calls it during a database blip must not open
 * the door.
 */

export interface AdminActor {
   /** `User.id` of the signed-in administrator. */
   id: string
   /** Role ids held, as stored in `UserRole`. */
   roles: string[]
}

/**
 * Read the caller's identity and roles.
 *
 * Returns `null` when the request is not an authenticated admin request, when
 * the subject has vanished, or when the lookup throws. A caller cannot
 * distinguish those cases from the outside, and should not.
 */
export async function adminActor(req: Request): Promise<AdminActor | null> {
   /* The proxy stamps these from the verified token and strips them from every
      public path, so a client cannot inject them. This is the same trust
      boundary `adminId` already relied on. */
   if (req.headers.get(USER_ROLE_HEADER) !== ADMIN_ROLE) return null

   const id = req.headers.get(USER_ID_HEADER)
   if (!id) return null

   return adminActorById(id)
}

/**
 * The same live-account lookup, for callers that already hold a verified
 * subject id rather than a `Request` — the admin page guard and the dashboard
 * layout, whose identity comes from the proxy headers or the session cookie.
 *
 * Roles, `isActive` and `isBanned` are re-read on every call: a demotion,
 * deactivation or ban must take effect immediately, not when the token the
 * account already holds happens to expire.
 */
export async function adminActorById(id: string): Promise<AdminActor | null> {
   try {
      const user = await prisma.user.findUnique({
         where: { id },
         select: {
            id: true,
            isActive: true,
            isBanned: true,
            roles: { select: { roleId: true } },
         },
      })

      /* A deactivated or banned account keeps its rows but loses its access
         immediately, without waiting for the token to expire. */
      if (!user?.isActive || user.isBanned) return null

      return { id: user.id, roles: user.roles.map((entry) => entry.roleId) }
   } catch {
      /* A database that cannot answer is a closed door, not an open one. */
      return null
   }
}

/**
 * 403 with a machine-readable body.
 *
 * The UI translates these; the routes never send prose. Same convention as the
 * refund and install endpoints.
 */
export function forbidden(): Response {
   return getErrorResponse(HTTP_STATUS_403, CONTRACT_FORBIDDEN)
}

/**
 * The gate itself.
 *
 * ```ts
 * const actor = await requirePermission(req, 'products', 'write')
 * if (!actor) return forbidden()
 * ```
 *
 * Returning the actor rather than a boolean keeps the common case one call: the
 * route almost always needs the id afterwards, for the audit row or for an
 * ownership check.
 */
export async function requirePermission(
   req: Request,
   section: Section,
   level: Level
): Promise<AdminActor | null> {
   const actor = await adminActor(req)
   if (!actor) return null

   return hasPermission(actor.roles, section, level) ? actor : null
}

/** Self-service credentials require a live staff account, not user-management access.
 * Identity must come from the protected proxy path; no target id is accepted.
 */
export async function requireAdminSelf(
   req: Request
): Promise<AdminActor | null> {
   const actor = await adminActor(req)
   if (!actor) return null
   return highestRank(actor.roles) > 0 ? actor : null
}

/**
 * Role ids for an audit row when the caller may only carry an actor id:
 * the known roles when supplied, otherwise a live lookup by id. Library
 * helpers (media sync, email/SMS settings, custom icons) use this so the
 * trail records real roles instead of a constant.
 */
export async function actorRolesOf(
   actorId: string,
   known?: readonly string[]
): Promise<readonly string[]> {
   if (known) return known
   const actor = await adminActorById(actorId)
   return actor?.roles ?? []
}
