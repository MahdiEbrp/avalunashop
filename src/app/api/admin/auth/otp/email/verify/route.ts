import { adminOnly } from '@/lib/admin-scope'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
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
import { ADMIN_SESSION_MINUTES, startSession } from '@/lib/session'
import { getErrorResponse } from '@/lib/utils'
import { NextRequest } from 'next/server'
import { ZodError, z } from 'zod'

const TRIPLE_COUNT = 3
const HTTP_OK_STATUS = 200
const ADMIN_OTP_VERIFY_2 = 'admin-otp-verify' as const
const ADMIN_OTP_VERIFY_IP = 'admin-otp-verify-ip' as const
const EMAIL = 'email' as const
const INSENSITIVE = 'insensitive' as const
const HTTP_UNAUTHORIZED_STATUS = 401
const INVALID_OTP = 'INVALID OTP' as const
const ADMIN = 'admin' as const
const HTTP_BAD_REQUEST_STATUS = 400
const FAILED_VALIDATIONS = 'failed validations' as const
const ADMIN_OTP_VERIFY_3 = '[ADMIN_OTP_VERIFY]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const verifyBody = z.object({
   email: z.coerce.string().min(TRIPLE_COUNT).max(HTTP_OK_STATUS),
   OTP: z.preprocess((value) => digitsOf(value), z.string().regex(OTP_PATTERN)),
})

const OWNER_CHALLENGE_SELECT = {
   id: true,
   otpHash: true,
   otpExpiresAt: true,
   otpAttempts: true,
} as const

async function POSTImpl(req: NextRequest) {
   try {
      const { email: rawEmail, OTP } = verifyBody.parse(await req.json())
      const email = rawEmail.toLowerCase()
      const ip = clientIp(req)

      const attemptKey = limitKey(ADMIN_OTP_VERIFY_2, ip, email)
      const verdict = await consumeAll([
         {
            key: limitKey(ADMIN_OTP_VERIFY_IP, ip, EMAIL),
            policy: AUTH_VERIFY_IP_POLICY,
         },
         { key: attemptKey, policy: AUTH_VERIFY_POLICY },
      ])

      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      /* Case-insensitive so a row stored as Owner@Example.com still matches.
         `adminOnly()` because `User` also holds customers: without it a
         customer row could match here, and `isOtpUsable` only checks that a
         challenge exists, not that the caller was ever allowed to have one. */
      const owner = await prisma.user.findFirst({
         where: { email: { equals: email, mode: INSENSITIVE }, ...adminOnly() },
         select: OWNER_CHALLENGE_SELECT,
      })

      if (!owner || !isOtpUsable(owner))
         return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, INVALID_OTP)

      const reserved = await prisma.user.updateMany({
         where: {
            id: owner.id,
            otpHash: owner.otpHash,
            otpAttempts: { lt: OTP_MAX_ATTEMPTS },
         },
         data: { otpAttempts: { increment: 1 } },
      })

      if (reserved.count === 0 || !otpMatches(owner.otpHash, email, OTP)) {
         return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, INVALID_OTP)
      }

      await prisma.user.update({
         where: { id: owner.id },
         data: { otpHash: null, otpExpiresAt: null, otpAttempts: 0 },
      })

      await forget(attemptKey)

      return await startSession(
         { sub: owner.id, role: ADMIN },
         ADMIN_SESSION_MINUTES
      )
   } catch (error: unknown) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            FAILED_VALIDATIONS,
            error
         )
      }

      console.error(ADMIN_OTP_VERIFY_3, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
