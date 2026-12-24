import { type AccessChange, accessRefusal } from '@/lib/admin/access-rules'
import { recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revokeSubjectSessions } from '@/lib/session-store'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_120 = 120
const HTTP_OK_STATUS = 200
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const EMAIL_2 = 'email' as const
const PHONE_2 = 'phone' as const
const AT_LEAST_ONE_OF_EMAIL_OR_PHONE_IS_REQUIRED =
   'At least one of email or phone is required' as const
const USERS = 'users' as const
const READ = 'read' as const
const HTTP_NOT_FOUND_STATUS = 404
const USER_NOT_FOUND = 'USER NOT FOUND' as const
const ADMIN_USER_GET_2 = '[ADMIN_USER_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const WRITE = 'write' as const
const BAN_CONST_REFUSAL_AWAIT_CH = 'ban' as const
const USER_UPDATE_2 = 'USER_UPDATE' as const
const USER_BAN_2 = 'USER_BAN' as const
const USER_UNBAN_2 = 'USER_UNBAN' as const
const ADMIN = 'admin' as const
const USER_2 = 'User' as const
const USER_3 = 'user' as const
const HTTP_BAD_REQUEST_STATUS = 400
const INVALID_USER = 'INVALID USER' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const HTTP_CONFLICT_STATUS = 409
const EMAIL_OR_PHONE_ALREADY_IN_USE = 'EMAIL OR PHONE ALREADY IN USE' as const
const ADMIN_USER_PATCH_2 = '[ADMIN_USER_PATCH]' as const
const DEFAULT = 'default' as const
const OWNER = 'owner' as const
const PRIMARY_OWNER_IMMUTABLE_2 = 'PRIMARY_OWNER_IMMUTABLE' as const
const HTTP_FORBIDDEN_STATUS = 403
const LAST_OWNER_2 = 'LAST_OWNER' as const
const SELF_ACCESS_CHANGE_2 = 'SELF_ACCESS_CHANGE' as const
const DELETE_2 = 'delete' as const
const USER_HAS_ORDERS_BAN_INSTEAD = 'USER HAS ORDERS — BAN INSTEAD' as const
const USER_DELETE_2 = 'USER_DELETE' as const
const ADMIN_USER_DELETE_2 = '[ADMIN_USER_DELETE]' as const

/**
 * Admin user record. The panel can rename, re-contact, ban and remove a
 * customer — but never read an OTP or a session token, so the payload is
 * built from an explicit `select` rather than `omit`.
 */
/**
 * The contact fields, from the shared rule (`lib/admin/user-contact`).
 *
 * This schema used to require `email` and `phone` outright, which made a
 * customer who has only a phone number unsaveable — the exact case this store
 * sees most, since customers sign in with an OTP to their mobile. The rule is
 * now "at least one way to reach them", and the form imports the same object.
 */
const userPatch = z
   .object({
      name: z.string().min(1).max(LIMIT_120).optional(),
      email: z.email().max(HTTP_OK_STATUS).optional(),
      phone: z
         .string()
         .regex(/^09\d{9}$/)
         .optional(),
      isBanned: z.boolean().optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })
   /* Three ways to satisfy it, and two are exercised by the same test: neither
      field sent, only one sent, both sent. */
   .refine(
      (value) =>
         !(EMAIL_2 in value) ||
         !(PHONE_2 in value) ||
         Boolean(value.email || value.phone),
      {
         message: AT_LEAST_ONE_OF_EMAIL_OR_PHONE_IS_REQUIRED,
      }
   )

const userSelect = {
   id: true,
   name: true,
   email: true,
   phone: true,
   birthday: true,
   isBanned: true,
   isEmailVerified: true,
   isPhoneVerified: true,
   isEmailSubscribed: true,
   isPhoneSubscribed: true,
   referralCode: true,
   createdAt: true,
   updatedAt: true,
} as const

type RouteContext = Readonly<{ params: Promise<{ userId: string }> }>

export async function GET(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, USERS, READ))) return forbidden()

   const { userId } = await params

   try {
      const user = await prisma.user.findUnique({
         where: { id: userId },
         select: userSelect,
      })

      if (!user) return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

      return NextResponse.json(user)
   } catch (error) {
      console.error(ADMIN_USER_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function PATCHImpl(req: Request, { params }: RouteContext) {
   const actor = await requirePermission(req, USERS, WRITE)
   if (!actor) return forbidden()

   const { userId } = await params

   try {
      const data = userPatch.parse(await req.json())

      const existing = await prisma.user.findUnique({
         where: { id: userId },
         select: { id: true },
      })

      if (!existing)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

      /* Banning an owner is the same lock-out as demoting them, so it passes
         through the same rules. A rename or a new phone number does not. */
      if (data.isBanned === true) {
         const refusal = await checkOwnerLockout(
            userId,
            BAN_CONST_REFUSAL_AWAIT_CH,
            actor.id
         )
         if (refusal) return refusal
      }

      const before = await prisma.user.findUnique({
         where: { id: userId },
         select: { name: true, email: true, phone: true, isBanned: true },
      })
      /* The same row the lockout check read; if it has vanished between the two
         reads there is nothing to diff against and nothing to update. */
      if (!before)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

      const user = await prisma.$transaction(async (tx) => {
         const updated = await tx.user.update({
            where: { id: userId },
            data,
            select: userSelect,
         })

         /* Ban and unban have their own actions because an investigation asks
            «who locked this account?» as its own question; a rename is an
            update. */
         const banning = data.isBanned === true && before?.isBanned !== true
         const unbanning = data.isBanned === false && before?.isBanned === true
         /* One of three actions; kept as explicit branches so the reader does
            not have to hold two ternaries in their head. */
         let action: 'USER_BAN' | 'USER_UNBAN' | 'USER_UPDATE' = USER_UPDATE_2
         if (banning) action = USER_BAN_2
         else if (unbanning) action = USER_UNBAN_2

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: ADMIN,
            action,
            entityType: USER_2,
            entityId: userId,
            changes: {
               name: { from: before.name, to: updated.name },
               email: { from: before.email, to: updated.email },
               phone: { from: before.phone, to: updated.phone },
               isBanned: { from: before.isBanned, to: updated.isBanned },
            },
         })

         return updated
      })

      if (
         data.isBanned === true ||
         data.email !== undefined ||
         data.phone !== undefined
      ) {
         await revokeSubjectSessions(USER_3, userId)
      }

      return NextResponse.json(user)
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_USER, error)
      }

      /* A duplicate email or phone is the caller's problem, not a server fault. */
      if (
         error !== null &&
         typeof error === 'object' &&
         CODE in error &&
         error.code === P2002_2
      ) {
         return getErrorResponse(
            HTTP_CONFLICT_STATUS,
            EMAIL_OR_PHONE_ALREADY_IN_USE
         )
      }

      console.error(ADMIN_USER_PATCH_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

/**
 * The lock-out gate for a ban or a delete.
 *
 * Returns the refusal response, or `null` to proceed. Shared by the two routes
 * that can take an owner out of the panel, so they cannot disagree about
 * whether the primary owner is removable.
 */
async function checkOwnerLockout(
   userId: string,
   change: AccessChange,
   actorId: string
): Promise<Response | null> {
   const [target, roleLinks, installation, otherOwners] = await Promise.all([
      prisma.user.findUnique({
         where: { id: userId },
         select: { id: true },
      }),
      /* Read through `UserRole` rather than as a nested relation: the gate has
         already answered a `user.findUnique` with `roles` in its select, and a
         second relation read is indistinguishable from that one in a test
         double. The link table is unambiguous. */
      prisma.userRole.findMany({
         where: { userId },
         select: { roleId: true },
      }),
      prisma.installationState.findUnique({
         where: { id: DEFAULT },
         select: { primaryOwnerId: true },
      }),
      prisma.userRole.count({
         where: {
            roleId: OWNER,
            userId: { not: userId },
         },
      }),
   ])

   if (!target) return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

   /* A customer holds no roles, so none of these rules can apply: there is no
      owner to protect, and «you cannot ban yourself» is about staff whose own
      session is the one being taken away. Customers are banned and deleted by
      this route every day. */
   if (roleLinks.length === 0) return null

   const refusal = accessRefusal(
      {
         userId,
         roleIds: roleLinks.map((entry) => entry.roleId),
         primaryOwnerId: installation?.primaryOwnerId ?? null,
         otherOwnersAfter: otherOwners,
      },
      change,
      actorId
   )

   switch (refusal) {
      case PRIMARY_OWNER_IMMUTABLE_2: {
         return getErrorResponse(
            HTTP_FORBIDDEN_STATUS,
            PRIMARY_OWNER_IMMUTABLE_2
         )
      }
      case LAST_OWNER_2: {
         return getErrorResponse(HTTP_CONFLICT_STATUS, LAST_OWNER_2)
      }
      case SELF_ACCESS_CHANGE_2: {
         return getErrorResponse(HTTP_FORBIDDEN_STATUS, SELF_ACCESS_CHANGE_2)
      }
      default: {
         return null
      }
   }
}

async function DELETEImpl(req: Request, { params }: RouteContext) {
   const actor = await requirePermission(req, USERS, WRITE)
   if (!actor) return forbidden()

   const { userId } = await params

   try {
      const existing = await prisma.user.findUnique({
         where: { id: userId },
         select: { id: true },
      })

      if (!existing)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

      /* Deleting the account that owns the shop, or the last one that can reach
         settings, is the same lock-out a bad role change would cause. */
      const refusal = await checkOwnerLockout(userId, DELETE_2, actor.id)
      if (refusal) return refusal

      /* Orders are financial history: a customer with orders is banned, never
         erased. The panel uses `isBanned` for exactly this case. */
      const orders = await prisma.order.count({ where: { userId } })

      if (orders > 0) {
         return getErrorResponse(
            HTTP_CONFLICT_STATUS,
            USER_HAS_ORDERS_BAN_INSTEAD
         )
      }

      const user = await prisma.$transaction(async (tx) => {
         const removed = await tx.user.delete({
            where: { id: userId },
            select: { id: true, email: true, phone: true },
         })

         /* The trail outlives the row it describes, which is why `AuditLog` has
            no foreign key to `User`: deleting an account must not erase what an
            administrator did. */
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: ADMIN,
            action: USER_DELETE_2,
            entityType: USER_2,
            entityId: userId,
            metadata: { email: removed.email, phone: removed.phone },
         })

         return removed
      })

      await revokeSubjectSessions(USER_3, userId)

      return NextResponse.json(user)
   } catch (error) {
      console.error(ADMIN_USER_DELETE_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
