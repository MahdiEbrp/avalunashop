import { type AccessChange, accessRefusal } from '@/lib/admin/access-rules'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { hashPassword } from '@/lib/password'
import { validateNewPassword } from '@/lib/password-policy'
import { canManageStaffTarget, highestRank } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revokeSubjectSessions } from '@/lib/session-store'
import {
   INVALID_USERNAME_MESSAGE,
   USERNAME_PATTERN,
   normalizeUsername,
} from '@/lib/username'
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
const RANK_TOO_HIGH = 'RANK_TOO_HIGH' as const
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
      /* Customer-door credential, editable only on customer accounts.
         Blank means "leave unchanged" for both fields. */
      username: z.preprocess(
         (value) =>
            typeof value === 'string' && value.trim() !== ''
               ? normalizeUsername(value)
               : undefined,
         z.string().regex(USERNAME_PATTERN, INVALID_USERNAME_MESSAGE).optional()
      ),
      customerPassword: z.preprocess(
         (value) =>
            typeof value === 'string' && value === '' ? undefined : value,
         z.string().max(200).optional()
      ),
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
   username: true,
   isCustomer: true,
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

/**
 * Seller scope: a seller (and, for peers, an admin) manages customers and
 * non-sensitive staff only. An owner/admin/seller account is a site user,
 * not «کاربر خودش», so it is refused here whatever the section grant says.
 * Self always passes — your own file is yours.
 */
async function staffScopeRefusal(
   actor: { id: string; roles: string[] },
   userId: string
): Promise<Response | null> {
   if (actor.id === userId) return null
   const targetRoles = await prisma.userRole.findMany({
      where: { userId },
      select: { roleId: true },
   })
   if (
      canManageStaffTarget(
         actor.roles,
         targetRoles.map((entry) => entry.roleId)
      )
   ) {
      return null
   }
   /* Support (read-only) reading a customer passes above only for managers;
      a plain reader with no sensitive target still needs the file, so fall
      through when the target holds no role at all. */
   if (targetRoles.length === 0) return null
   return forbidden()
}

/**
 * The seller-scope guard for a PATCH, applied only when the request
 * actually moves a sensitive field — contact details, or the ban flag.
 * Running it unconditionally refused ordinary edits (renaming the owner
 * while the form resubmits their stored address) and shadowed the
 * specific `RANK_TOO_HIGH` / `PRIMARY_OWNER_IMMUTABLE` contact refusals
 * with a plain `FORBIDDEN`. It still earns its place after them: banning
 * or unbanning a non-primary owner passes the lock-out rules when other
 * owners remain, and scope is what stops an admin doing it. A
 * customer-credential change carries its own rank gate in
 * `prepareCustomerCredential`, so it is not repeated here.
 */
async function sensitiveScopeRefusal(input: {
   actor: { id: string; roles: string[] }
   userId: string
   contactChanged: boolean
   nextBanned: boolean | undefined
   currentBanned: boolean
}): Promise<Response | null> {
   const banChanged =
      input.nextBanned !== undefined && input.nextBanned !== input.currentBanned
   if (!input.contactChanged && !banChanged) return null
   return staffScopeRefusal(input.actor, input.userId)
}

export async function GET(req: Request, { params }: RouteContext) {
   const actor = await requirePermission(req, USERS, READ)
   if (!actor) return forbidden()

   const { userId } = await params
   const scopeRefusal = await staffScopeRefusal(actor, userId)
   if (scopeRefusal) return scopeRefusal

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
         through the same rules. */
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
         select: {
            name: true,
            email: true,
            phone: true,
            username: true,
            isCustomer: true,
            isBanned: true,
         },
      })
      /* The same row the lockout check read; if it has vanished between the two
         reads there is nothing to diff against and nothing to update. */
      if (!before)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

      /* A contact change is a credential change: whoever controls the new
         mailbox or number receives the OTP and password-reset mail for this
         account. Letting `users:write` re-point an equal-or-higher-ranked
         account — above all the primary owner — at an attacker's mailbox is
         therefore an account takeover, not an edit, and it is refused with
         the same rank rule the revoke-sessions route applies. Only an actual
         change counts: a form resubmitting the stored address while renaming
         the account must keep working. */
      const { emailChanged, phoneChanged, contactChanged } = contactChanges(
         data,
         before
      )

      if (contactChanged) {
         const refusal = await checkContactChange(actor, userId)
         if (refusal) return refusal
      }

      const scopeRefusal = await sensitiveScopeRefusal({
         actor,
         userId,
         contactChanged,
         nextBanned: data.isBanned,
         currentBanned: before.isBanned,
      })
      if (scopeRefusal) return scopeRefusal

      const credential = await prepareCustomerCredential({
         actor,
         userId,
         data,
         before,
         contactChanged,
      })
      if (credential.refusal) return credential.refusal
      const { customerPasswordHash } = credential

      /* Revoke before the write as well as after it, the way the owner
         self-edit route does: a session minted against the old contact
         details in the window between the two must not survive either. */
      if (contactChanged) await revokeContactSessions(userId)

      const user = await applyUserPatch({
         actorId: actor.id,
         actorRoles: actor.roles,
         userId,
         data,
         before,
         emailChanged,
         phoneChanged,
         customerPasswordHash,
      })

      await revokeAfterPatch({
         userId,
         contactChanged,
         customerPasswordHash,
         banned: data.isBanned === true,
      })

      return NextResponse.json(user)
   } catch (error) {
      return patchErrorResponse(error)
   }
}

/**
 * The customer username + password are a credential too, and only a customer
 * account may hold one: setting it on a staff row would mint a storefront
 * door for an account that deliberately has none. The rank gate is the
 * contact-change one — re-pointing a peer's credential is a takeover,
 * whoever's door it opens. Returns the refusal, or the hash to store.
 */
async function prepareCustomerCredential(input: {
   actor: { id: string; roles: string[] }
   userId: string
   data: z.infer<typeof userPatch>
   before: { username: string | null; isCustomer: boolean }
   contactChanged: boolean
}): Promise<{ refusal: Response | null; customerPasswordHash?: string }> {
   const { actor, userId, data, before, contactChanged } = input
   const usernameChanged =
      data.username !== undefined && data.username !== before.username
   const customerCredentialChanged =
      usernameChanged || data.customerPassword !== undefined
   if (customerCredentialChanged && !before.isCustomer) {
      return {
         refusal: getErrorResponse(HTTP_BAD_REQUEST_STATUS, 'NOT_A_CUSTOMER'),
      }
   }
   const passwordRefusal = customerPasswordRefusal(data.customerPassword)
   if (passwordRefusal) return { refusal: passwordRefusal }
   if (usernameChanged && (await usernameTakenByOther(data.username, userId))) {
      return {
         refusal: getErrorResponse(HTTP_CONFLICT_STATUS, 'USERNAME_TAKEN'),
      }
   }
   if (customerCredentialChanged && !contactChanged) {
      const refusal = await checkContactChange(actor, userId)
      if (refusal) return { refusal }
   }
   return {
      refusal: null,
      customerPasswordHash: data.customerPassword
         ? await hashPassword(data.customerPassword)
         : undefined,
   }
}

function customerPasswordRefusal(
   customerPassword: string | undefined
): Response | null {
   if (!customerPassword) return null
   const problem = validateNewPassword(customerPassword, customerPassword)
   if (!problem) return null
   return getErrorResponse(
      HTTP_BAD_REQUEST_STATUS,
      problem === 'too_short' ? 'PASSWORD_TOO_SHORT' : 'PASSWORD_TOO_LONG'
   )
}

async function usernameTakenByOther(
   username: string | undefined,
   userId: string
): Promise<boolean> {
   const existing = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
   })
   return existing !== null && existing.id !== userId
}

async function revokeAfterPatch(input: {
   userId: string
   contactChanged: boolean
   customerPasswordHash?: string
   banned: boolean
}) {
   if (input.contactChanged) {
      await revokeContactSessions(input.userId)
      return
   }
   /* An operator-reset customer password ends the customer's sessions:
      whoever held the old secret may be why it was reset. A ban does too. */
   if (input.customerPasswordHash || input.banned) {
      await revokeSubjectSessions(USER_3, input.userId)
   }
}

/** Which contact details this PATCH actually changes, against the stored row. */
function contactChanges(
   data: z.infer<typeof userPatch>,
   before: { email: string | null; phone: string | null }
) {
   const emailChanged =
      data.email !== undefined &&
      data.email.toLowerCase() !== before.email?.toLowerCase()
   const phoneChanged = data.phone !== undefined && data.phone !== before.phone
   return {
      emailChanged,
      phoneChanged,
      contactChanged: emailChanged || phoneChanged,
   }
}

function patchErrorResponse(error: unknown): Response {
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
   return getErrorResponse(HTTP_INTERNAL_ERROR_STATUS, INTERNAL_ERROR_MESSAGE)
}

/**
 * The write itself, with its audit row in the same transaction: a trail
 * that can fail independently is a trail with silent holes.
 */
async function applyUserPatch(input: {
   actorId: string
   actorRoles?: readonly string[]
   userId: string
   data: z.infer<typeof userPatch>
   before: {
      name: string | null
      email: string | null
      phone: string | null
      username: string | null
      isCustomer: boolean
      isBanned: boolean
   }
   customerPasswordHash?: string
   emailChanged: boolean
   phoneChanged: boolean
}) {
   const {
      actorId,
      actorRoles,
      userId,
      data,
      before,
      emailChanged,
      phoneChanged,
      customerPasswordHash,
   } = input
   return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
         where: { id: userId },
         data: userUpdateData(
            data,
            emailChanged,
            phoneChanged,
            customerPasswordHash
         ),
         select: userSelect,
      })

      /* Ban and unban have their own actions because an investigation asks
         «who locked this account?» as its own question; a rename is an
         update. */
      const banning = data.isBanned === true && before.isBanned !== true
      const unbanning = data.isBanned === false && before.isBanned === true
      /* One of three actions; kept as explicit branches so the reader does
         not have to hold two ternaries in their head. */
      let action: 'USER_BAN' | 'USER_UNBAN' | 'USER_UPDATE' = USER_UPDATE_2
      if (banning) action = USER_BAN_2
      else if (unbanning) action = USER_UNBAN_2

      await recordAudit(tx, {
         actorId,
         actorRole: auditActorRole(actorRoles ?? []),
         action,
         entityType: USER_2,
         entityId: userId,
         changes: {
            name: { from: before.name, to: updated.name },
            email: { from: before.email, to: updated.email },
            phone: { from: before.phone, to: updated.phone },
            isBanned: { from: before.isBanned, to: updated.isBanned },
            username: { from: before.username, to: updated.username },
            ...(customerPasswordHash
               ? {
                    customerPasswordHash: {
                       from: '[redacted]',
                       to: '[redacted]',
                    },
                 }
               : {}),
         },
      })

      return updated
   })
}

/**
 * The update payload for a PATCH, with pending credentials cleared when a
 * contact detail actually changed: codes issued to the old address/number
 * must not remain redeemable against the new one, and the new detail is
 * unverified until its owner proves control of it.
 */
function userUpdateData(
   data: z.infer<typeof userPatch>,
   emailChanged: boolean,
   phoneChanged: boolean,
   customerPasswordHash?: string
) {
   /* The plaintext never reaches Prisma: only its hash, when one was set. */
   const rest = { ...data }
   delete rest.customerPassword
   const credential = customerPasswordHash ? { customerPasswordHash } : {}
   if (!emailChanged && !phoneChanged) return { ...rest, ...credential }
   return {
      ...rest,
      ...credential,
      otpHash: null,
      otpExpiresAt: null,
      otpAttempts: 0,
      passwordResetHash: null,
      passwordResetExpiresAt: null,
      ...(emailChanged ? { isEmailVerified: false } : {}),
      ...(phoneChanged ? { isPhoneVerified: false } : {}),
   }
}

/** Both session namespaces: the old contact details open neither door. */
async function revokeContactSessions(userId: string) {
   await Promise.all([
      revokeSubjectSessions(ADMIN, userId),
      revokeSubjectSessions(USER_3, userId),
   ])
}

/**
 * The rank gate for a contact change, or `null` to proceed.
 *
 * Your own account is always yours to re-point. Anyone else's is refused
 * when the target is the primary owner — immutable to everyone else,
 * whatever the role table says — or holds a role ranked at or above the
 * actor's, the same rule `revoke-sessions` applies. Customers hold no
 * roles and rank zero, so ordinary support edits are untouched.
 */
async function checkContactChange(
   actor: { id: string; roles: string[] },
   userId: string
): Promise<Response | null> {
   if (actor.id === userId) return null

   const [targetRoles, installation] = await Promise.all([
      prisma.userRole.findMany({
         where: { userId },
         select: { roleId: true },
      }),
      prisma.installationState.findUnique({
         where: { id: DEFAULT },
         select: { primaryOwnerId: true },
      }),
   ])

   if (installation?.primaryOwnerId === userId) {
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, PRIMARY_OWNER_IMMUTABLE_2)
   }

   const targetRank = highestRank(targetRoles.map((entry) => entry.roleId))
   if (targetRank > 0 && targetRank >= highestRank(actor.roles)) {
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, RANK_TOO_HIGH)
   }

   return null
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

      const scopeRefusal = await staffScopeRefusal(actor, userId)
      if (scopeRefusal) return scopeRefusal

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
            actorRole: auditActorRole(actor.roles),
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
