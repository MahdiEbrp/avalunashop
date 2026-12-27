import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import {
   SMS_PROVIDER,
   readEmailSmsConfig,
   saveEmailConfig,
   saveSmsConfig,
   sendEmailMessage,
   sendSmsMessage,
   testEmailConnection,
   testSmsConnection,
} from '@/lib/email-sms'
import { isPrimaryAdministrator } from '@/lib/permissions'
import { adminActor, forbidden } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { isEmailValid, isIranianPhoneNumberValid } from '@/lib/validators'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const INVALID_INPUT = 'INVALID_INPUT' as const
const SAVE_FAILED = 'EMAIL_SMS_SAVE_FAILED' as const
const READ_FAILED = 'EMAIL_SMS_READ_FAILED' as const
const ENCRYPTION_KEY_NOT_CONFIGURED = 'ENCRYPTION_KEY_NOT_CONFIGURED' as const
const HOST_LABEL = /^[a-zA-Z0-9-]+$/

/** A dotted hostname whose labels neither start nor end with a hyphen. */
function isHostname(value: string): boolean {
   return value
      .split('.')
      .every(
         (label) =>
            HOST_LABEL.test(label) &&
            !label.startsWith('-') &&
            !label.endsWith('-')
      )
}

/**
 * The «ایمیل و پیامک» screen's endpoint.
 *
 * Owner only, like `/api/admin/settings/keys`: these are the credentials the
 * store sends mail and SMS with, and `settings` is the section
 * `adminGrants()` withholds from every other administrator.
 *
 * `GET` returns the masked configuration (a secret is only ever reported as
 * configured-or-not and where it came from), `PUT` saves one channel, and
 * `POST` runs «تست اتصال» or «ارسال پیام». A send re-tests the connection
 * server-side first, so skipping the wizard's test step gains nothing.
 */
async function ownerActor(req: Request) {
   const actor = await adminActor(req)
   return actor !== null && isPrimaryAdministrator(actor.roles) ? actor : null
}

const emailConfigSchema = z.object({
   host: z.string().trim().min(1).max(253).refine(isHostname, 'INVALID_HOST'),
   port: z.number().int().min(1).max(65_535).nullable().optional(),
   secure: z.boolean(),
   user: z.string().trim().min(5).max(200).refine(isEmailValid, 'INVALID_USER'),
   password: z.string().max(200).optional(),
   fromName: z.string().trim().max(80).optional(),
   fromAddress: z
      .string()
      .trim()
      .max(200)
      .refine((value) => value === '' || isEmailValid(value), 'INVALID_FROM')
      .optional(),
})

const smsConfigSchema = z.object({
   provider: z.literal(SMS_PROVIDER),
   sender: z.string().trim().max(20).regex(/^\d*$/, 'INVALID_SENDER'),
   apiKey: z.string().trim().max(500).optional(),
})

const saveSchema = z.discriminatedUnion('channel', [
   z.object({ channel: z.literal('email'), config: emailConfigSchema }),
   z.object({ channel: z.literal('sms'), config: smsConfigSchema }),
])

const actionSchema = z.discriminatedUnion('channel', [
   z.object({
      channel: z.literal('email'),
      action: z.enum(['test', 'send']),
      config: emailConfigSchema.optional(),
      message: z
         .object({
            to: z
               .string()
               .trim()
               .max(200)
               .refine(isEmailValid, 'INVALID_RECIPIENT'),
            subject: z.string().trim().min(1).max(200),
            body: z.string().trim().min(1).max(5000),
         })
         .optional(),
   }),
   z.object({
      channel: z.literal('sms'),
      action: z.enum(['test', 'send']),
      config: smsConfigSchema.optional(),
      message: z
         .object({
            to: z
               .string()
               .trim()
               .max(20)
               .refine(isIranianPhoneNumberValid, 'INVALID_RECIPIENT'),
            subject: z.string().trim().max(200).optional(),
            body: z.string().trim().min(1).max(1000),
         })
         .optional(),
   }),
])

function invalid(error: unknown) {
   if (error instanceof SyntaxError) {
      return NextResponse.json({ message: INVALID_INPUT }, { status: 400 })
   }
   if (error instanceof ZodError) {
      return NextResponse.json(
         { message: INVALID_INPUT, issues: error.issues },
         { status: 400 }
      )
   }
   return null
}

export async function GET(req: Request) {
   if (!(await ownerActor(req))) return forbidden()

   try {
      return NextResponse.json(await readEmailSmsConfig(), {
         headers: { 'cache-control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error('[ADMIN_EMAIL_SMS_GET]', error)
      return NextResponse.json({ message: READ_FAILED }, { status: 500 })
   }
}

async function PUTImpl(req: Request) {
   const actor = await ownerActor(req)
   if (!actor) return forbidden()

   try {
      const input = saveSchema.parse(await req.json())

      await (input.channel === 'email'
         ? saveEmailConfig(input.config, actor.id)
         : saveSmsConfig(input.config, actor.id))

      return NextResponse.json({ saved: true, ...(await readEmailSmsConfig()) })
   } catch (error) {
      const refusal = invalid(error)
      if (refusal) return refusal
      if (
         error instanceof Error &&
         error.message.includes('APP_SETTINGS_ENCRYPTION_KEY')
      ) {
         return NextResponse.json(
            { message: ENCRYPTION_KEY_NOT_CONFIGURED },
            { status: 503 }
         )
      }
      console.error('[ADMIN_EMAIL_SMS_PUT]', error)
      return NextResponse.json({ message: SAVE_FAILED }, { status: 500 })
   }
}

type ActionInput = z.infer<typeof actionSchema>
type EmailAction = Extract<ActionInput, { channel: 'email' }>
type SmsAction = Extract<ActionInput, { channel: 'sms' }>

function resultResponse(result: { ok: boolean }) {
   return NextResponse.json(result, { status: result.ok ? 200 : 502 })
}

function missingMessage() {
   return NextResponse.json({ message: INVALID_INPUT }, { status: 400 })
}

async function emailAction(input: EmailAction) {
   if (input.action === 'test') {
      return resultResponse(await testEmailConnection(input.config))
   }
   if (!input.message) return missingMessage()

   return resultResponse(
      await sendEmailMessage({
         config: input.config,
         to: input.message.to,
         subject: input.message.subject,
         body: input.message.body,
      })
   )
}

async function smsAction(input: SmsAction) {
   if (input.action === 'test') {
      return resultResponse(await testSmsConnection(input.config))
   }
   if (!input.message) return missingMessage()

   return resultResponse(
      await sendSmsMessage({
         config: input.config,
         to: input.message.to,
         text: input.message.subject
            ? `${input.message.subject}\n${input.message.body}`
            : input.message.body,
      })
   )
}

async function POSTImpl(req: Request) {
   const actor = await ownerActor(req)
   if (!actor) return forbidden()

   try {
      const input = actionSchema.parse(await req.json())
      return input.channel === 'email'
         ? await emailAction(input)
         : await smsAction(input)
   } catch (error) {
      const refusal = invalid(error)
      if (refusal) return refusal
      console.error('[ADMIN_EMAIL_SMS_POST]', error)
      return NextResponse.json({ message: SAVE_FAILED }, { status: 500 })
   }
}

export const PUT = withBrowserMutationReceipt(PUTImpl)
export const POST = withBrowserMutationReceipt(POSTImpl)
