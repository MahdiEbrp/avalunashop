import { rejectAuthPolicy } from '@/lib/auth-policy'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { mergeGuestCart, parseGuestCart } from '@/lib/cart-merge'
import { PASSWORD_PROBLEM, customerAuthError } from '@/lib/customer-auth'
import { hashPassword } from '@/lib/password'
import { validateNewPassword } from '@/lib/password-policy'
import prisma from '@/lib/prisma'
import {
   AUTH_IP_POLICY,
   AUTH_SEND_POLICY,
   OTP_SIGNUP_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { USER_SESSION_MINUTES, startSession } from '@/lib/session'
import {
   INVALID_USERNAME_MESSAGE,
   USERNAME_TAKEN_MESSAGE,
   isValidUsername,
   normalizeUsername,
} from '@/lib/username'
import { getErrorResponse } from '@/lib/utils'
import { NextRequest } from 'next/server'
import { ZodError, z } from 'zod'

/**
 * Customer registration with username + password.
 *
 * Creates a pure customer — `isCustomer: true`, no roles, no email or phone
 * required — and signs them in with the same `user` session OTP issues.
 * Unlike login, this is a new account, so `signupEnabled` gates it too.
 * A taken username is a plain 409: registration cannot hide which names
 * exist the way login hides which credentials are wrong.
 */

const bodySchema = z.object({
   username: z.string().trim().min(1).max(64),
   password: z.string().min(1).max(200),
   confirmPassword: z.string().min(1).max(200),
   name: z.string().trim().max(120).optional(),
   /* Validated line by line in parseGuestCart, never trusted here. */
   cart: z.unknown().optional(),
})

async function POSTImpl(req: NextRequest) {
   try {
      const input = bodySchema.parse(await req.json())
      const username = normalizeUsername(input.username)

      if (!isValidUsername(username)) {
         return customerAuthError(
            400,
            'INVALID_USERNAME',
            INVALID_USERNAME_MESSAGE
         )
      }

      const problem = validateNewPassword(input.password, input.confirmPassword)
      if (problem) {
         const { code, message } = PASSWORD_PROBLEM[problem]
         return customerAuthError(400, code, message)
      }

      const ip = clientIp(req)
      const verdict = await consumeAll([
         {
            key: limitKey('customer-register-ip', ip, 'register'),
            policy: AUTH_IP_POLICY,
         },
         {
            key: limitKey('customer-register', ip, username),
            policy: AUTH_SEND_POLICY,
         },
         {
            key: limitKey('customer-register-signup', ip, 'signup'),
            policy: OTP_SIGNUP_POLICY,
         },
      ])
      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      const policyError = await rejectAuthPolicy('username', false)
      if (policyError) return policyError

      const existing = await prisma.user.findUnique({
         where: { username },
         select: { id: true },
      })
      if (existing) {
         return customerAuthError(409, 'USERNAME_TAKEN', USERNAME_TAKEN_MESSAGE)
      }

      const created = await prisma.user.create({
         data: {
            username,
            customerPasswordHash: await hashPassword(input.password),
            name: input.name?.trim() ? input.name.trim() : null,
            isCustomer: true,
         },
         select: { id: true },
      })

      await mergeGuestCart(created.id, parseGuestCart(input.cart))

      return await startSession(
         { sub: created.id, role: 'user' },
         USER_SESSION_MINUTES
      )
   } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
         return customerAuthError(
            400,
            'INVALID_USERNAME',
            INVALID_USERNAME_MESSAGE
         )
      }
      /* The pre-check covers the quiet path; this covers two registrations
         racing for the same username. */
      if (
         error &&
         typeof error === 'object' &&
         'code' in error &&
         error.code === 'P2002'
      ) {
         return customerAuthError(409, 'USERNAME_TAKEN', USERNAME_TAKEN_MESSAGE)
      }

      console.error('[CUSTOMER_PASSWORD_REGISTER]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
