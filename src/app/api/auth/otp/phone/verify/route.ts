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
const OTP_VERIFY_PHONE = 'otp-verify-phone' as const
const OTP_VERIFY_IP = 'otp-verify-ip' as const
const PHONE = 'phone' as const
const HTTP_UNAUTHORIZED_STATUS = 401
const INVALID_OTP = 'INVALID OTP' as const
const USER = 'user' as const
const HTTP_BAD_REQUEST_STATUS = 400
const FAILED_VALIDATIONS = 'failed validations' as const
const OTP_PHONE_VERIFY_2 = '[OTP_PHONE_VERIFY]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const verifyBody = z.object({
   phone: z.preprocess(
      (value) => digitsOf(value),
      z.string().min(TRIPLE_COUNT).max(HTTP_OK_STATUS)
   ),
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
   isPhoneVerified: true,
   isEmailVerified: true,
} as const

async function POSTImpl(req: NextRequest) {
   try {
      const { phone, OTP, cart } = verifyBody.parse(await req.json())
      const number = phone.toLowerCase()
      const ip = clientIp(req)

      const attemptKey = limitKey(OTP_VERIFY_PHONE, ip, number)
      const verdict = await consumeAll([
         {
            key: limitKey(OTP_VERIFY_IP, ip, PHONE),
            policy: AUTH_VERIFY_IP_POLICY,
         },
         { key: attemptKey, policy: AUTH_VERIFY_POLICY },
      ])

      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      const user = await prisma.user.findUnique({
         where: { phone: number },
         select: CHALLENGE_SELECT,
      })

      const policyError = await rejectAuthPolicy(
         PHONE,
         user?.isPhoneVerified === true || user?.isEmailVerified === true
      )
      if (policyError) return policyError

      if (!user || user.isBanned || !isOtpUsable(user)) {
         return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, INVALID_OTP)
      }

      const reserved = await prisma.user.updateMany({
         where: {
            id: user.id,
            otpHash: user.otpHash,
            otpAttempts: { lt: OTP_MAX_ATTEMPTS },
         },
         data: { otpAttempts: { increment: 1 } },
      })

      if (reserved.count === 0 || !otpMatches(user.otpHash, number, OTP)) {
         return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, INVALID_OTP)
      }

      const verified = await prisma.user.update({
         where: { id: user.id },
         data: {
            isPhoneVerified: true,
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

      console.error(OTP_PHONE_VERIFY_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
