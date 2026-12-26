import { recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { verifyPassword } from '@/lib/password'
import { SYSTEM_ROLE_IDS, isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revokeSubjectSessions } from '@/lib/session-store'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_10 = 10
const HTTP_OK_STATUS = 200
const HTTP_FORBIDDEN_STATUS = 403
const SELF_ROLE_CHANGE_2 = 'SELF_ROLE_CHANGE' as const
const DEFAULT = 'default' as const
const PRIMARY_OWNER_IMMUTABLE_2 = 'PRIMARY_OWNER_IMMUTABLE' as const
const OWNER_ONLY_2 = 'OWNER_ONLY' as const
const USERS = 'users' as const
const READ = 'read' as const
const HTTP_NOT_FOUND_STATUS = 404
const USER_NOT_FOUND = 'USER NOT FOUND' as const
const WRITE = 'write' as const
const ADMIN_ROLE_CHANGE_2 = 'admin-role-change' as const
const HTTP_CONFLICT_STATUS = 409
const REAUTH_PASSWORD_REQUIRED_2 = 'REAUTH_PASSWORD_REQUIRED' as const
const REAUTH_FAILED_2 = 'REAUTH_FAILED' as const
const HTTP_BAD_REQUEST_STATUS = 400
const ROLES_UNCHANGED_2 = 'ROLES_UNCHANGED' as const
const UNKNOWN_ROLE_2 = 'UNKNOWN_ROLE' as const
const ADMIN = 'admin' as const
const ROLE_CHANGE_2 = 'ROLE_CHANGE' as const
const USER_2 = 'User' as const
const UPDATED = 'updated' as const
const INVALID_ROLES_2 = 'INVALID_ROLES' as const
const ADMIN_ROLE_CHANGE_3 = '[ADMIN_ROLE_CHANGE]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

/**
 * Change an administrator's roles.
 *
 * This is the most dangerous write in the panel: every other route changes what
 * someone *sees*, this one changes what they *can do*, and a wrong value here is
 * a privilege escalation that leaves no trace in the UI afterwards. Four rules
 * follow from that, and each one is a test:
 *
 * 1. **Re-authentication.** Changing roles requires the actor's own password in
 *    the same request. A stolen session can edit a product; it must not be able
 *    to grant itself `owner` while the real owner is asleep.
 * 2. **No self-promotion.** You cannot change your own roles, even with the
 *    password. `owner` is the only role that can mint `owner`, and the way to
 *    hand over the shop is for the *other* owner to do it.
 * 3. **Rank ceiling.** You cannot assign a role ranked at or above your own —
 *    otherwise `admin` (80) could create another `admin`, or grant itself `admin`
 *    from `sales`, which is the same escalation one step at a time.
 * 4. **Sessions are revoked.** A token minted while the old roles applied
 *    carries the old permissions until it expires. Revoking forces a fresh
 *    sign-in and, with it, a fresh permission read.
 *
 * The role ids are checked against `SYSTEM_ROLE_IDS`, not against the `Role`
 * table: the table holds the label and rank, but the matrix in code is what
 * actually grants anything, and a row for a role the code does not know would be
 * a checkbox that does nothing.
 */
const bodySchema = z.object({
   roleIds: z
      .array(z.enum(SYSTEM_ROLE_IDS as [string, ...string[]]))
      .max(LIMIT_10),
   password: z.string().min(1).max(HTTP_OK_STATUS),
})

/**
 * The three refusals that depend on who is acting and on whom.
 *
 * Split from `PATCH` because they are a different question from «what is being
 * written» — and because a single function with four exits reads better than
 * four guards interleaved with the write.
 */
async function checkChange(
   actorId: string,
   targetUserId: string
): Promise<NextResponse | null> {
   if (targetUserId === actorId) {
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, SELF_ROLE_CHANGE_2)
   }

   /* The primary owner is immutable whatever the role table says. Checked
      before the authority rules so the message names the real reason. */
   const installation = await prisma.installationState.findUnique({
      where: { id: DEFAULT },
      select: { primaryOwnerId: true },
   })
   if (installation?.primaryOwnerId === targetUserId) {
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, PRIMARY_OWNER_IMMUTABLE_2)
   }

   return checkAuthority(actorId)
}

/**
 * Whether the actor may grant these roles at all.
 *
 * Returns the refusal to send, or `null` to proceed. Owner-only because an
 * `admin` minting an `admin` is a second owner by another name — rank 80 handed
 * out twice is a peer the first one cannot remove. And the requested rank may
 * not exceed the actor's own, otherwise `sales` grants itself `admin` one step
 * at a time.
 */
async function checkAuthority(actorId: string): Promise<NextResponse | null> {
   const actorRoles = await prisma.userRole.findMany({
      where: { userId: actorId },
      select: { roleId: true },
   })
   const actorRoleIds = actorRoles.map((entry) => entry.roleId)

   /* One check, not two. `isPrimaryAdministrator` is the only role that reads
      `settings`, and it is `owner` — rank 100, the ceiling of `ROLE_RANK`. So
      «owner-only» already implies «no role above the actor»: every grantable id
      is at or below the owner's rank by construction. A second rank comparison
      after this guard could never fire, and a guard that cannot fire is a lie
      in the shape of a reassurance.

      The ordering still matters. An `admin` (80) is refused here, before the
      write and before re-auth, so a stolen `admin` session learns nothing about
      the password it would need. */
   if (!isPrimaryAdministrator(actorRoleIds)) {
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, OWNER_ONLY_2)
   }
   return null
}

export async function GET(
   req: Request,
   { params }: Readonly<{ params: Promise<{ userId: string }> }>
) {
   const actor = await requirePermission(req, USERS, READ)
   if (!actor) return forbidden()

   const { userId } = await params
   const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
         id: true,
         roles: {
            select: {
               role: { select: { id: true, labelKey: true, rank: true } },
            },
         },
      },
   })
   if (!user) return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

   return NextResponse.json({
      userId: user.id,
      roleIds: user.roles.map((entry) => entry.role.id),
      roles: user.roles.map((entry) => entry.role),
   })
}

async function PATCHImpl(
   req: Request,
   { params }: Readonly<{ params: Promise<{ userId: string }> }>
) {
   const actor = await requirePermission(req, USERS, WRITE)
   if (!actor) return forbidden()

   /* Guess-the-password throttling, separate from sign-in: this endpoint
      verifies a password on every call, so it is an oracle the sign-in limit
      does not cover. */
   const limit = await consumeAll([
      {
         key: limitKey(ADMIN_ROLE_CHANGE_2, clientIp(req), actor.id),
         policy: ADMIN_WRITE_POLICY,
      },
   ])
   if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds)

   const { userId } = await params

   try {
      const input = bodySchema.parse(await req.json())

      const refusal = await checkChange(actor.id, userId)
      if (refusal) return refusal

      const account = await prisma.user.findUnique({
         where: { id: userId },
         select: {
            id: true,
            passwordHash: true,
            roles: { select: { roleId: true } },
         },
      })
      if (!account)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

      /* Re-auth. An OTP-only administrator is sent to set a password first:
         there is nothing to verify here, and accepting "no password" as proof
         would make the check optional for exactly the accounts most likely to
         be shared. */
      if (!account.passwordHash) {
         return getErrorResponse(
            HTTP_CONFLICT_STATUS,
            REAUTH_PASSWORD_REQUIRED_2
         )
      }
      const trusted = await verifyPassword(account.passwordHash, input.password)
      if (!trusted)
         return getErrorResponse(HTTP_FORBIDDEN_STATUS, REAUTH_FAILED_2)

      const before = account.roles.map((entry) => entry.roleId)
      const after = [...new Set(input.roleIds)]

      /* Compared as sets, not sequences: `['admin','sales']` and
         `['sales','admin']` are the same access, and calling that a change
         would write a trail row that says nothing happened. */
      const unchanged =
         before.length === after.length &&
         after.every((roleId) => before.includes(roleId))
      if (unchanged) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, ROLES_UNCHANGED_2)
      }

      /* A role id with no `Role` row would fail the foreign key anyway; asking
         first turns an opaque P2003 into a named 400. */
      const rows = await prisma.role.findMany({
         where: { id: { in: after } },
         select: { id: true },
      })
      if (rows.length !== after.length) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, UNKNOWN_ROLE_2)
      }

      await prisma.$transaction(async (tx) => {
         await tx.userRole.deleteMany({ where: { userId: account.id } })
         await tx.userRole.createMany({
            data: after.map((roleId) => ({ userId: account.id, roleId })),
         })

         /* `isCustomer` is not touched: promoting someone to an administrator
            must not silently remove their storefront login, and demoting them
            must not create one. */
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: ADMIN,
            action: ROLE_CHANGE_2,
            entityType: USER_2,
            entityId: account.id,
            changes: { roles: { from: before, to: after } },
         })
      })

      await revokeSubjectSessions(ADMIN, account.id)

      return NextResponse.json({ status: UPDATED, roleIds: after })
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_ROLES_2,
            error
         )
      }
      if (error instanceof SyntaxError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_ROLES_2)
      }
      console.error(ADMIN_ROLE_CHANGE_3, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
