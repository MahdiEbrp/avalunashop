import { rejectAuthPolicy } from '@/lib/auth-policy'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { digitsOf } from '@/lib/digits'
import { deliverNotification } from '@/lib/notifications'
import { generateOtp, isOtpCoolingDown, otpFields } from '@/lib/otp'
import prisma from '@/lib/prisma'
import {
   AUTH_IP_POLICY,
   AUTH_SEND_POLICY,
   AUTH_TARGET_DAILY_POLICY,
   SMS_GLOBAL_HOURLY_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { sendTransactionalSMS } from '@/lib/sms'
import { generateUnsubscribeToken } from '@/lib/unsubscribe'
import { getErrorResponse } from '@/lib/utils'
import { isIranianPhoneNumberValid } from '@/lib/validators'
import { NextRequest, NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_32 = 32
const HTTP_BAD_REQUEST_STATUS = 400
const INCORRECT_PHONE = 'Incorrect phone' as const
const OTP_SEND_IP = 'otp-send-ip' as const
const PHONE = 'phone' as const
const OTP_SEND_PHONE = 'otp-send-phone' as const
const OTP_DAILY_PHONE = 'otp-daily-phone' as const
const GLOBAL = 'global' as const
const SMS_BUDGET = 'sms-budget' as const
const TRANSACTIONAL = 'transactional' as const
const SUCCESS = 'success' as const
const SMS_CHANNEL_SMS = 'sms' as const
const OTP_TEMPLATE_OTP = 'otp' as const
const CODE = 'Code' as const
const FAILED_VALIDATIONS = 'failed validations' as const
const OTP_PHONE_TRY_2 = '[OTP_PHONE_TRY]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const tryPhoneSchema = z.object({
   phone: z.preprocess((val) => digitsOf(val), z.string().min(1).max(LIMIT_32)),
})

async function POSTImpl(req: NextRequest) {
   try {
      const parsed = tryPhoneSchema.safeParse(await req.json())
      if (!parsed.success || !isIranianPhoneNumberValid(parsed.data.phone)) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INCORRECT_PHONE)
      }

      const phone = parsed.data.phone
      const number = phone.toLowerCase()
      const ip = clientIp(req)

      const verdict = await consumeAll([
         {
            key: limitKey(OTP_SEND_IP, ip, PHONE),
            policy: AUTH_IP_POLICY,
         },
         {
            key: limitKey(OTP_SEND_PHONE, ip, number),
            policy: AUTH_SEND_POLICY,
         },
         {
            key: limitKey(OTP_DAILY_PHONE, GLOBAL, number),
            policy: AUTH_TARGET_DAILY_POLICY,
         },
         {
            key: limitKey(SMS_BUDGET, GLOBAL, TRANSACTIONAL),
            policy: SMS_GLOBAL_HOURLY_POLICY,
         },
      ])

      if (!verdict.allowed) {
         return tooManyRequests(verdict.retryAfterSeconds)
      }

      const existing = await prisma.user.findUnique({
         where: { phone: number },
         select: {
            isEmailVerified: true,
            otpExpiresAt: true,
            isBanned: true,
            isPhoneVerified: true,
         },
      })

      const policyError = await rejectAuthPolicy(
         PHONE,
         existing?.isPhoneVerified === true ||
            existing?.isEmailVerified === true
      )
      if (policyError) return policyError

      if (
         existing?.isBanned ||
         isOtpCoolingDown(existing?.otpExpiresAt ?? null)
      ) {
         return NextResponse.json({ status: SUCCESS, phone }, { status: 200 })
      }

      const OTP = generateOtp()
      const fields = otpFields(number, OTP)

      await prisma.user.upsert({
         where: { phone: number },
         update: fields,
         /* Minted with the row so a new customer's unsubscribe link is a
            CSPRNG token, not the column's enumerable `cuid()` default. */
         create: {
            phone: number,
            ...fields,
            emailUnsubscribeToken: generateUnsubscribeToken(),
         },
      })

      await deliverNotification({
         channel: SMS_CHANNEL_SMS,
         template: OTP_TEMPLATE_OTP,
         recipient: phone,
         context: { userId: number },
         send: () =>
            sendTransactionalSMS({
               Mobile: phone,
               TemplateId: 100_000,
               Parameters: [{ name: CODE, value: OTP }],
            }),
      })

      return NextResponse.json({ status: SUCCESS, phone }, { status: 200 })
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            FAILED_VALIDATIONS,
            error
         )
      }

      console.error(OTP_PHONE_TRY_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
