import config from '@/config/site'
import Mail from '@/emails/verify'
import { adminOnly } from '@/lib/admin-scope'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { sendMail } from '@/lib/mail'
import { generateOtp, isOtpCoolingDown, otpFields } from '@/lib/otp'
import prisma from '@/lib/prisma'
import {
   AUTH_IP_POLICY,
   AUTH_SEND_POLICY,
   AUTH_TARGET_DAILY_POLICY,
   clientIp,
   consume,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { getErrorResponse } from '@/lib/utils'
import { isEmailValid } from '@/lib/validators'
import messages from '@/message/fa.json'
import { render } from '@react-email/render'
import { createTranslator } from 'next-intl'
import { NextRequest, NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PERSIAN_LOCALE = 'fa' as const
const API_CONST_API_T_CREATE_TRANS = 'api' as const
const HTTP_OK_STATUS = 200
const HTTP_BAD_REQUEST_STATUS = 400
const INCORRECT_EMAIL = 'Incorrect Email' as const
const ADMIN_OTP_SEND_IP = 'admin-otp-send-ip' as const
const EMAIL = 'email' as const
const ADMIN_OTP_SEND = 'admin-otp-send' as const
const INSENSITIVE = 'insensitive' as const
const ADMIN_OTP_DAILY = 'admin-otp-daily' as const
const GLOBAL = 'global' as const
const OTP_SUBJECT = 'otpSubject' as const
const ADMIN_OTP_EMAIL_DELIVERY_2 = '[ADMIN_OTP_EMAIL_DELIVERY]' as const
const SUCCESS = 'success' as const
const FAILED_VALIDATIONS = 'failed validations' as const
const ADMIN_OTP_TRY_2 = '[ADMIN_OTP_TRY]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const apiT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: API_CONST_API_T_CREATE_TRANS,
})

const adminTrySchema = z.object({
   email: z.string().trim().min(1).max(HTTP_OK_STATUS),
})

async function POSTImpl(req: NextRequest) {
   try {
      const parsed = adminTrySchema.safeParse(await req.json())
      if (!parsed.success || !isEmailValid(parsed.data.email)) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INCORRECT_EMAIL)
      }

      const address = parsed.data.email.toLowerCase()
      const ip = clientIp(req)

      /* The admin door gets per-IP, per-(IP, address), and global daily caps;
         the admin address is the most valuable target in the app. */
      const verdict = await consumeAll([
         {
            key: limitKey(ADMIN_OTP_SEND_IP, ip, EMAIL),
            policy: AUTH_IP_POLICY,
         },
         {
            key: limitKey(ADMIN_OTP_SEND, ip, address),
            policy: AUTH_SEND_POLICY,
         },
      ])

      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      /* An unknown address gets the exact same response as a known one, so the
         endpoint cannot be used to enumerate admin accounts. The cooldown is
         silent for the same reason: no 429 for a real admin only.

         `adminOnly()` is not an enumeration guard — it is the authorisation
         guard. `User` holds customers as well, and a customer who shares an
         address with a former `Owner` row would otherwise be issued an admin
         sign-in code for their own mailbox. Filtering in the query (rather
         than after it) keeps the response timing identical for the two
         uninteresting cases: no such user, and a customer. */
      const owner = await prisma.user.findFirst({
         where: {
            email: { equals: address, mode: INSENSITIVE },
            ...adminOnly(),
         },
         select: { id: true, otpExpiresAt: true },
      })

      if (owner && !isOtpCoolingDown(owner.otpExpiresAt)) {
         /* The daily budget is spent only when a code is really issued. Charged
            up front it let anyone burn an admin's 15 deliveries for the day with
            fifteen requests that sent no mail at all. */
         const daily = await consume(
            limitKey(ADMIN_OTP_DAILY, GLOBAL, address),
            AUTH_TARGET_DAILY_POLICY
         )
         if (!daily.allowed) return tooManyRequests(daily.retryAfterSeconds)

         const OTP = generateOtp()

         await prisma.user.update({
            where: { id: owner.id },
            data: otpFields(address, OTP),
         })

         // Delivery is best-effort; a failure is logged, never returned.
         await sendMail({
            name: config.name,
            to: address,
            subject: apiT(OTP_SUBJECT),
            html: await render(Mail({ code: OTP, name: config.name })),
         }).catch((error: unknown) => {
            console.error(ADMIN_OTP_EMAIL_DELIVERY_2, error)
         })
      }

      return NextResponse.json(
         { status: SUCCESS, email: address },
         { status: 200 }
      )
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            FAILED_VALIDATIONS,
            error
         )
      }

      console.error(ADMIN_OTP_TRY_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
