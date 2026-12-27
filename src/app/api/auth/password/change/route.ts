import { rejectAuthPolicy } from '@/lib/auth-policy'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { PASSWORD_PROBLEM, customerAuthError } from '@/lib/customer-auth'
import { hashPassword, verifyPassword } from '@/lib/password'
import { validateNewPassword } from '@/lib/password-policy'
import prisma from '@/lib/prisma'
import {
   USER_WRITE_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { revokeSubjectSessions } from '@/lib/session-store'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import {
   INVALID_USERNAME_MESSAGE,
   USERNAME_TAKEN_MESSAGE,
   isValidUsername,
   normalizeUsername,
} from '@/lib/username'
import { getErrorResponse } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { NextRequest, NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

/**
 * Set or change your own customer username / password, from the profile.
 *
 * Unlike its login/register siblings this endpoint needs a session, so
 * `src/proxy.ts` exempts exactly this path from the public `/api/auth`
 * prefix: the proxy verifies the customer token and stamps `X-USER-ID` /
 * `X-USER-ROLE`, the same identity the profile APIs trust. An admin session
 * does not pass — the role must be `user`.
 *
 * Rules mirror the admin change-password route: replacing a password proves
 * the current one (a stolen session must not lock the owner out); setting
 * the first one needs only the session, which is how an OTP customer adds
 * this door. A password change revokes every customer session including
 * the caller's — the revocation helper cannot spare the current token, and
 * a fresh token minted in the same second would read as revoked — so the
 * profile UI sends the customer back to sign in. A username-only change
 * revokes nothing.
 */

const profileT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: 'profile',
})

const bodySchema = z.object({
   username: z.string().trim().min(1).max(64).optional(),
   currentPassword: z.string().max(200).optional(),
   newPassword: z.string().min(1).max(200).optional(),
   confirmPassword: z.string().min(1).max(200).optional(),
})

async function POSTImpl(req: NextRequest) {
   const userId = req.headers.get('X-USER-ID')
   if (!userId || req.headers.get('X-USER-ROLE') !== 'user') {
      return getErrorResponse(401, 'Unauthorized')
   }

   const verdict = await consumeAll([
      {
         key: limitKey('customer-password-change', clientIp(req), userId),
         policy: USER_WRITE_POLICY,
      },
   ])
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   try {
      const policyError = await rejectAuthPolicy('username', true)
      if (policyError) return policyError

      const input = bodySchema.parse(await req.json())
      if (!input.username && !input.newPassword) {
         return customerAuthError(
            400,
            'NOTHING_TO_CHANGE',
            profileT('usernamePasswordFailed')
         )
      }

      const account = await loadCustomerAccount(userId)
      if (!account) return getErrorResponse(401, 'Unauthorized')
      if (!account.isCustomer || !account.isActive || account.isBanned) {
         return getErrorResponse(403, 'ACCOUNT_BANNED')
      }

      const assembled = await assembleChange(account, input)
      if (assembled.error) return assembled.error
      const data = assembled.data ?? {}

      const updated = await prisma.user.update({
         where: { id: account.id },
         data,
         select: { username: true, customerPasswordHash: true },
      })

      const passwordChanged = data.customerPasswordHash !== undefined
      if (passwordChanged) await revokeSubjectSessions('user', account.id)

      return NextResponse.json({
         status: 'changed',
         username: updated.username,
         hasCustomerPassword: updated.customerPasswordHash !== null,
         sessionsRevoked: passwordChanged,
      })
   } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
         return customerAuthError(
            400,
            'INVALID_USERNAME',
            INVALID_USERNAME_MESSAGE
         )
      }
      if (
         error &&
         typeof error === 'object' &&
         'code' in error &&
         error.code === 'P2002'
      ) {
         return customerAuthError(409, 'USERNAME_TAKEN', USERNAME_TAKEN_MESSAGE)
      }

      console.error('[CUSTOMER_PASSWORD_CHANGE]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)

interface Account {
   id: string
   username: string | null
   customerPasswordHash: string | null
}

/** The new username to store, `undefined` for "unchanged", or the refusal. */
async function resolveUsernameChange(
   account: Account,
   rawUsername: string
): Promise<{ error?: Response; username?: string }> {
   const username = normalizeUsername(rawUsername)
   if (!isValidUsername(username)) {
      return {
         error: customerAuthError(
            400,
            'INVALID_USERNAME',
            INVALID_USERNAME_MESSAGE
         ),
      }
   }
   if (username === account.username) return {}
   const existing = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
   })
   if (existing && existing.id !== account.id) {
      return {
         error: customerAuthError(
            409,
            'USERNAME_TAKEN',
            USERNAME_TAKEN_MESSAGE
         ),
      }
   }
   return { username }
}

/** The new hash to store, or the refusal. */
async function resolvePasswordChange(
   account: Account,
   input: z.infer<typeof bodySchema>
): Promise<{ error?: Response; hash?: string }> {
   const newPassword = input.newPassword ?? ''
   const problem = validateNewPassword(newPassword, input.confirmPassword ?? '')
   if (problem) {
      const { code, message } = PASSWORD_PROBLEM[problem]
      return { error: customerAuthError(400, code, message) }
   }

   if (account.customerPasswordHash) {
      const valid = await verifyPassword(
         account.customerPasswordHash,
         input.currentPassword ?? ''
      )
      if (!valid) {
         return {
            error: customerAuthError(
               403,
               'CURRENT_PASSWORD_WRONG',
               profileT('currentPasswordWrong')
            ),
         }
      }
      const same = await verifyPassword(
         account.customerPasswordHash,
         newPassword
      )
      if (same) {
         return {
            error: customerAuthError(
               400,
               'PASSWORD_UNCHANGED',
               profileT('usernamePasswordFailed')
            ),
         }
      }
   } else if (input.currentPassword) {
      /* No password to compare against, but one was supplied — a stale form.
         Refusing keeps the two shapes from diverging. */
      return {
         error: customerAuthError(
            403,
            'CURRENT_PASSWORD_WRONG',
            profileT('currentPasswordWrong')
         ),
      }
   }

   return { hash: await hashPassword(newPassword) }
}

function loadCustomerAccount(userId: string) {
   return prisma.user.findUnique({
      where: { id: userId },
      select: {
         id: true,
         username: true,
         customerPasswordHash: true,
         isCustomer: true,
         isActive: true,
         isBanned: true,
      },
   })
}

/** The update payload for the fields actually supplied, or the refusal. */
async function assembleChange(
   account: Account,
   input: z.infer<typeof bodySchema>
): Promise<{
   error?: Response
   data?: { username?: string; customerPasswordHash?: string }
}> {
   const data: { username?: string; customerPasswordHash?: string } = {}
   if (input.username) {
      const resolved = await resolveUsernameChange(account, input.username)
      if (resolved.error) return { error: resolved.error }
      if (resolved.username) data.username = resolved.username
   }
   if (input.newPassword) {
      const resolved = await resolvePasswordChange(account, input)
      if (resolved.error) return { error: resolved.error }
      data.customerPasswordHash = resolved.hash
   }
   return { data }
}
