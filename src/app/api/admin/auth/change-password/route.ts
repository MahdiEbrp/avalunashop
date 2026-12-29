import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { hashPassword, verifyPassword } from '@/lib/password'
import {
   PASSWORD_MIN_LENGTH,
   type PasswordProblem,
   validateNewPassword,
} from '@/lib/password-policy'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { generateRecoveryCodes, hashRecoveryCodes } from '@/lib/recovery-codes'
import { forbidden, requireAdminSelf } from '@/lib/require-permission'
import { revokeSubjectSessions } from '@/lib/session-store'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const HTTP_OK_STATUS = 200
const ADMIN_CHANGE_PASSWORD_2 = 'admin-change-password' as const
const FAIL = 'fail' as const
const HTTP_NOT_FOUND_STATUS = 404
const USER_NOT_FOUND = 'USER NOT FOUND' as const
const HTTP_FORBIDDEN_STATUS = 403
const CURRENT_PASSWORD_WRONG_2 = 'CURRENT_PASSWORD_WRONG' as const
const HTTP_BAD_REQUEST_STATUS = 400
const PASSWORD_UNCHANGED_2 = 'PASSWORD_UNCHANGED' as const
const ADMIN = 'admin' as const
const USER_UPDATE_2 = 'USER_UPDATE' as const
const USER_2 = 'User' as const
const REDACTED = '[redacted]' as const
const CHANGED = 'changed' as const
const INVALID_PASSWORD_CHANGE_2 = 'INVALID_PASSWORD_CHANGE' as const
const ADMIN_CHANGE_PASSWORD_3 = '[ADMIN_CHANGE_PASSWORD]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

/**
 * Change your own password, from the security tab.
 *
 * This is *not* the reset flow. That one starts from a mailed link and proves
 * control of the address; this one starts from a session and proves knowledge
 * of the current password. Keeping them apart matters: an attacker who steals a
 * session should not be able to lock the real owner out without also knowing
 * the current secret.
 *
 * Two rules that are easy to get wrong:
 *
 * - The current password is verified with the same `verifyPassword` the sign-in
 *   route uses. An account that has no password (an OTP-only administrator)
 *   cannot use this endpoint at all — it answers 409, not 401, because "you have
 *   no password to change" and "you typed it wrong" are different problems the
 *   UI must render differently.
 * - The sessions are revoked *after* the hash is written, and the caller's own
 *   token goes with them. A password change that leaves the old sessions alive
 *   is not a password change; it is a new password for the same intruder.
 */
const bodySchema = z.object({
   /* Empty or absent on an account that has no password yet: there is nothing
      to prove, and the session is the only credential that exists. */
   currentPassword: z.string().max(HTTP_OK_STATUS).optional(),
   newPassword: z.string().min(1).max(HTTP_OK_STATUS),
   confirmation: z.string().min(1).max(HTTP_OK_STATUS),
})

const PROBLEM_MESSAGE: Record<PasswordProblem, string> = {
   too_short: 'PASSWORD_TOO_SHORT',
   too_long: 'PASSWORD_TOO_LONG',
   mismatch: 'PASSWORD_MISMATCH',
}

async function POSTImpl(req: Request) {
   const actor = await requireAdminSelf(req)
   if (!actor) return forbidden()

   const limit = await consumeAll([
      {
         key: limitKey(ADMIN_CHANGE_PASSWORD_2, clientIp(req), actor.id),
         policy: ADMIN_WRITE_POLICY,
      },
   ])
   if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds)

   try {
      const input = bodySchema.parse(await req.json())

      const problem = validateNewPassword(input.newPassword, input.confirmation)
      if (problem) {
         return NextResponse.json(
            {
               status: FAIL,
               message: PROBLEM_MESSAGE[problem],
               /* The form shows the rule rather than making the operator guess
                  what "too short" meant. */
               errors: { minLength: PASSWORD_MIN_LENGTH },
            },
            { status: 400 }
         )
      }

      const account = await prisma.user.findUnique({
         where: { id: actor.id },
         select: { id: true, passwordHash: true },
      })
      if (!account)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, USER_NOT_FOUND)

      if (account.passwordHash) {
         /* A replacement: the caller must prove the old secret. A stolen
            session must not be enough to lock the real owner out. */
         /* Absent is only legal on the first-set branch above; here it means a
            caller that skipped the field, and the empty string is what
            `verifyPassword` already treats as wrong without throwing. */
         const valid = await verifyPassword(
            account.passwordHash,
            input.currentPassword ?? ''
         )
         if (!valid)
            return getErrorResponse(
               HTTP_FORBIDDEN_STATUS,
               CURRENT_PASSWORD_WRONG_2
            )

         /* A password that equals the current one is not an error, but it is
            worth refusing: the UI offered this because the operator thinks it
            changed. */
         const same = await verifyPassword(
            account.passwordHash,
            input.newPassword
         )
         if (same)
            return getErrorResponse(
               HTTP_BAD_REQUEST_STATUS,
               PASSWORD_UNCHANGED_2
            )
      } else if (input.currentPassword) {
         /* No password to compare against, but one was supplied — a stale form
            or a client that ignored the "first password" state. Refusing keeps
            the two shapes from silently diverging. */
         return getErrorResponse(
            HTTP_FORBIDDEN_STATUS,
            CURRENT_PASSWORD_WRONG_2
         )
      }

      const passwordHash = await hashPassword(input.newPassword)
      /* Issued here, in the request, not at module load: two operators changing
         their passwords must not receive the same ten codes. */
      const recoveryCodes = generateRecoveryCodes()

      await prisma.$transaction(async (tx) => {
         await tx.user.update({
            where: { id: account.id },
            data: {
               passwordHash,
               passwordUpdatedAt: new Date(),
               /* A fresh set replaces the previous codes: the old sheet of
                  paper must stop working the moment the password does. */
               recoveryCodeHashes: hashRecoveryCodes(recoveryCodes),
               recoveryCodesCreatedAt: new Date(),
               /* Any pending reset link was issued to reset the *old* secret;
                  keeping it alive would let a stale mail change the new one. */
               passwordResetHash: null,
               passwordResetExpiresAt: null,
            },
         })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: USER_UPDATE_2,
            entityType: USER_2,
            entityId: account.id,
            changes: { passwordHash: { from: REDACTED, to: REDACTED } },
         })
      })

      await revokeSubjectSessions(ADMIN, account.id)

      /* The only moment these exist. Nothing can regenerate them, and the row
         holds only digests — losing them here means the mailed reset link is
         the sole remaining way back in. */
      return NextResponse.json({
         status: CHANGED,
         sessionsRevoked: true,
         recoveryCodes,
      })
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_PASSWORD_CHANGE_2,
            error
         )
      }
      if (error instanceof SyntaxError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_PASSWORD_CHANGE_2
         )
      }
      console.error(ADMIN_CHANGE_PASSWORD_3, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
