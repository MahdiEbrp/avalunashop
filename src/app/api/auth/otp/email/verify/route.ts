import { rejectAuthPolicy } from '@/lib/auth-policy'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { mergeGuestCart, parseGuestCart } from '@/lib/cart-merge'
import { digitsOf } from '@/lib/digits'
import {
   OTP_MAX_ATTEMPTS,
   OTP_PATTERN,
   isOtpUsable,
   otpMatches,
} from '@/lib/otp'
import prisma from '@/lib/prisma'
import {
   AUTH_VERIFY_IP_POLICY,
   AUTH_VERIFY_POLICY,
   clientIp,
   consumeAll,
   forget,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { USER_SESSION_MINUTES, startSession } from '@/lib/session'
import { getErrorResponse } from '@/lib/utils'
import { NextRequest } from 'next/server'
import { ZodError, z } from 'zod'

const TRIPLE_COUNT = 3
const HTTP_OK_STATUS = 200
const OTP_VERIFY_EMAIL = 'otp-verify-email' as const
const OTP_VERIFY_IP = 'otp-verify-ip' as const
const EMAIL = 'email' as const
const HTTP_UNAUTHORIZED_STATUS = 401
const INVALID_OTP = 'INVALID OTP' as const
const USER = 'user' as const
const HTTP_BAD_REQUEST_STATUS = 400
const FAILED_VALIDATIONS = 'failed validations' as const
const OTP_EMAIL_VERIFY_2 = '[OTP_EMAIL_VERIFY]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const verifyBody = z.object({
   email: z.coerce.string().min(TRIPLE_COUNT).max(HTTP_OK_STATUS),
   OTP: z.preprocess((value) => digitsOf(value), z.string().regex(OTP_PATTERN)),
   /* Validated line by line in parseGuestCart, never trusted here. */
   cart: z.unknown().optional(),
})

const CHALLENGE_SELECT = {
   id: true,
   otpHash: true,
   otpExpiresAt: true,
   otpAttempts: true,
   isBanned: true,
   isEmailVerified: true,
   isPhoneVerified: true,
} as const

async function POSTImpl(req: NextRequest) {
   try {
      /* The body is attacker-controlled: validate before it touches a query. */
      const { email, OTP, cart } = verifyBody.parse(await req.json())
      const address = email.toLowerCase()
      const ip = clientIp(req)

      const attemptKey = limitKey(OTP_VERIFY_EMAIL, ip, address)
      const verdict = await consumeAll([
         {
            key: limitKey(OTP_VERIFY_IP, ip, EMAIL),
            policy: AUTH_VERIFY_IP_POLICY,
         },
         { key: attemptKey, policy: AUTH_VERIFY_POLICY },
      ])

      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      const user = await prisma.user.findUnique({
         where: { email: address },
         select: CHALLENGE_SELECT,
      })

      const policyError = await rejectAuthPolicy(
         EMAIL,
         user?.isEmailVerified === true || user?.isPhoneVerified === true
      )
      if (policyError) return policyError

      if (!user || user.isBanned || !isOtpUsable(user)) {
         return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, INVALID_OTP)
      }

      /* Reserve the attempt before comparing, in one conditional write. Parallel
         guesses then cannot all read the counter before any of them increments it. */
      const reserved = await prisma.user.updateMany({
         where: {
            id: user.id,
            otpHash: user.otpHash,
            otpAttempts: { lt: OTP_MAX_ATTEMPTS },
         },
         data: { otpAttempts: { increment: 1 } },
      })

      if (reserved.count === 0 || !otpMatches(user.otpHash, address, OTP)) {
         return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, INVALID_OTP)
      }

      /* Single use: the code is burned as soon as it verifies. */
      const verified = await prisma.user.update({
         where: { id: user.id },
         data: {
            isEmailVerified: true,
            otpHash: null,
            otpExpiresAt: null,
            otpAttempts: 0,
         },
      })

      await forget(attemptKey)
      await mergeGuestCart(verified.id, parseGuestCart(cart))

      return await startSession(
         { sub: verified.id, role: USER },
         USER_SESSION_MINUTES
      )
   } catch (error: unknown) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            FAILED_VALIDATIONS,
            error
         )
      }

      console.error(OTP_EMAIL_VERIFY_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
