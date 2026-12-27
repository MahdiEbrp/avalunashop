import { rejectAuthPolicy } from '@/lib/auth-policy'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { mergeGuestCart, parseGuestCart } from '@/lib/cart-merge'
import { spendCustomerVerificationTime } from '@/lib/customer-auth'
import { verifyPassword } from '@/lib/password'
import prisma from '@/lib/prisma'
import {
   AUTH_VERIFY_IP_POLICY,
   AUTH_VERIFY_POLICY,
   type LimitPolicy,
   clientIp,
   consumeAll,
   forget,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { USER_SESSION_MINUTES, startSession } from '@/lib/session'
import { isValidUsername, normalizeUsername } from '@/lib/username'
import { getErrorResponse } from '@/lib/utils'
import { NextRequest } from 'next/server'
import { ZodError, z } from 'zod'

/**
 * Customer sign-in with username + password, alongside OTP.
 *
 * Mirrors the admin password route's credential handling, against the
 * separate `customerPasswordHash` column: an unknown username, an account
 * with no customer password, a non-customer / inactive / banned account and
 * a wrong password all produce the same 401, and the no-hash cases still
 * spend an Argon2 verification so timing does not separate them. The admin
 * `passwordHash` is never read here, so an admin password cannot open this
 * door (and this password cannot open the admin one).
 *
 * `signupEnabled` is not required: this is an existing account signing in.
 */

const bodySchema = z.object({
   username: z.string().trim().min(1).max(64),
   password: z.string().min(1).max(200),
   /* Validated line by line in parseGuestCart, never trusted here. */
   cart: z.unknown().optional(),
})

const CUSTOMER_CREDENTIALS_SELECT = {
   id: true,
   customerPasswordHash: true,
   isCustomer: true,
   isActive: true,
   isBanned: true,
} as const

const INVALID_CREDENTIALS = 'INVALID CREDENTIALS'

/* The per-target budget the admin route documents: per-(IP, username) and
   per-IP alone let a pool of addresses guess against one account forever. */
const CUSTOMER_PASSWORD_TARGET_POLICY: LimitPolicy = {
   limit: 20,
   windowMs: 10 * 60_000,
}

async function POSTImpl(req: NextRequest) {
   try {
      const {
         username: rawUsername,
         password,
         cart,
      } = bodySchema.parse(await req.json())
      const username = normalizeUsername(rawUsername)

      /* A username that cannot exist answers like a wrong password. */
      if (!isValidUsername(username)) {
         return getErrorResponse(401, INVALID_CREDENTIALS)
      }

      const ip = clientIp(req)
      const attemptKey = limitKey('customer-password', ip, username)
      const verdict = await consumeAll([
         {
            key: limitKey('customer-password-ip', ip, 'login'),
            policy: AUTH_VERIFY_IP_POLICY,
         },
         { key: attemptKey, policy: AUTH_VERIFY_POLICY },
         {
            key: limitKey('customer-password-target', 'global', username),
            policy: CUSTOMER_PASSWORD_TARGET_POLICY,
         },
      ])
      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      const policyError = await rejectAuthPolicy('username', true)
      if (policyError) return policyError

      const user = await prisma.user.findUnique({
         where: { username },
         select: CUSTOMER_CREDENTIALS_SELECT,
      })

      if (!user?.customerPasswordHash) {
         await spendCustomerVerificationTime()
         return getErrorResponse(401, INVALID_CREDENTIALS)
      }

      const matches = await verifyPassword(user.customerPasswordHash, password)
      if (!matches || !user.isCustomer || !user.isActive || user.isBanned) {
         return getErrorResponse(401, INVALID_CREDENTIALS)
      }

      await forget(attemptKey)
      await mergeGuestCart(user.id, parseGuestCart(cart))

      return await startSession(
         { sub: user.id, role: 'user' },
         USER_SESSION_MINUTES
      )
   } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
         return getErrorResponse(401, INVALID_CREDENTIALS)
      }

      console.error('[CUSTOMER_PASSWORD_LOGIN]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
