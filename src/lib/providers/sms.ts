/**
 * The two SMS adapters.
 *
 * `LiveSmsProvider` is the pre-existing sms.ir call, moved here verbatim so its
 * behaviour — the explicit API-key check, the bounded timeout, the status
 * validation — cannot drift while the seam is introduced.
 *
 * `FakeSmsProvider` accepts the same input and records it. It does not *pretend*
 * to succeed silently: it writes a `CapturedMessage` row so the code that was
 * "sent" is readable, which is the only way a login flow can be demonstrated on
 * a machine with no SMS account.
 */
import { readValue } from '@/lib/app-secrets'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const SMS_IR = 'sms.ir' as const
const SMS_API_KEY_NOT_CONFIGURED_2 = 'SMS_API_KEY_NOT_CONFIGURED' as const
const HTTPS_API_SMS_IR_V1_SEND_VERIFY =
   'https://api.sms.ir/v1/send/verify' as const
const HTTP_POST_METHOD = 'POST' as const
const SIGNAL_ABORT_SIGNAL_TIMEO_10000 = 10_000
const JSON_CONTENT_TYPE = 'application/json' as const
const VALUE_ = ' · ' as const
const FAKE = 'fake' as const
const STRING_CHANNEL_SMS = 'sms' as const
const EXPORT_ASYNC_FUNCTION_REA_50 = 50
const SORT_DESCENDING = 'desc' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_providers_sms' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface TransactionalSmsInput {
   Mobile: string
   TemplateId: number
   Parameters: { name: string; value: string }[]
}

/** A message a fake adapter accepted. Mirrors `CapturedMessage`. */
export interface SmsMessage {
   id: string
   recipient: string
   body: string
   template: string | null
   createdAt: Date
}

export interface SmsProvider {
   readonly name: 'sms.ir' | 'fake'
   send(input: TransactionalSmsInput): Promise<unknown>
}

const SMS_API_KEY_SETTING = 'sms-api-key' as const
const HTTPS_API_SMS_IR_V1_CREDIT = 'https://api.sms.ir/v1/credit' as const
const HTTPS_API_SMS_IR_V1_SEND_BULK = 'https://api.sms.ir/v1/send/bulk' as const

/**
 * The effective sms.ir key: the sealed `sms-api-key` AppSetting the
 * «ایمیل و پیامک» screen writes, then the `SMS_API_KEY` environment
 * variable `readValue` already falls back to. Never logged.
 */
export async function resolveSmsApiKey(): Promise<string | null> {
   return await readValue(SMS_API_KEY_SETTING)
}

export type SmsDeliveryFailure =
   | 'SMS_API_KEY_NOT_CONFIGURED'
   | 'SMS_AUTH_FAILED'
   | 'SMS_CREDIT_INSUFFICIENT'
   | 'SMS_SENDER_INVALID'
   | 'SMS_RECIPIENT_REJECTED'
   | 'SMS_CONNECTION_FAILED'
   | 'SMS_SEND_FAILED'

export interface SmsDeliveryResult {
   ok: boolean
   error: SmsDeliveryFailure | null
   /** Account credit sms.ir reported on a connection test, when it did. */
   credit: number | null
}

interface SmsIrBody {
   status?: unknown
   data?: unknown
}

async function smsIrRequest(
   apiKey: string,
   url: string,
   init: { method: string; body?: string }
): Promise<{ httpStatus: number; body: SmsIrBody | null }> {
   const response = await fetch(url, {
      method: init.method,
      signal: AbortSignal.timeout(SIGNAL_ABORT_SIGNAL_TIMEO_10000),
      headers: {
         'X-API-KEY': apiKey,
         'Content-Type': JSON_CONTENT_TYPE,
         Accept: JSON_CONTENT_TYPE,
      },
      ...(init.body ? { body: init.body } : {}),
   })
   const body = (await response.json().catch(() => null)) as SmsIrBody | null

   return { httpStatus: response.status, body }
}

/** sms.ir answers `status: 1` on success; anything else is a refusal. */
function smsIrAccepted(httpStatus: number, body: SmsIrBody | null): boolean {
   return httpStatus >= 200 && httpStatus < 300 && body?.status === 1
}

function smsFailureOf(httpStatus: number): SmsDeliveryFailure {
   if (httpStatus === 401 || httpStatus === 403) return 'SMS_AUTH_FAILED'
   if (httpStatus === 402) return 'SMS_CREDIT_INSUFFICIENT'

   return 'SMS_SEND_FAILED'
}

/**
 * The «تست اتصال» for SMS: reads the account credit, which authenticates
 * the key without sending (or charging for) a message.
 */
export async function verifySmsConnection(
   apiKey: string
): Promise<SmsDeliveryResult> {
   try {
      const { httpStatus, body } = await smsIrRequest(
         apiKey,
         HTTPS_API_SMS_IR_V1_CREDIT,
         { method: 'GET' }
      )

      if (!smsIrAccepted(httpStatus, body)) {
         return { ok: false, error: smsFailureOf(httpStatus), credit: null }
      }

      return {
         ok: true,
         error: null,
         credit: typeof body?.data === 'number' ? body.data : null,
      }
   } catch {
      /* Network/timeout only — the key is in a header, never in a message
         this could log. */
      return { ok: false, error: 'SMS_CONNECTION_FAILED', credit: null }
   }
}

/**
 * One free-text SMS through sms.ir's bulk endpoint, from the operator's own
 * line. Template sends (OTP, order notices) keep using `LiveSmsProvider`;
 * this is the «ارسال پیام» step, where the text is whatever was typed.
 */
export async function sendSmsText(input: {
   apiKey: string
   sender: string
   to: string
   text: string
}): Promise<SmsDeliveryResult> {
   const lineNumber = Number.parseInt(input.sender, 10)
   if (!Number.isInteger(lineNumber) || lineNumber <= 0) {
      return { ok: false, error: 'SMS_SENDER_INVALID', credit: null }
   }

   try {
      const { httpStatus, body } = await smsIrRequest(
         input.apiKey,
         HTTPS_API_SMS_IR_V1_SEND_BULK,
         {
            method: HTTP_POST_METHOD,
            body: JSON.stringify({
               lineNumber,
               messageTexts: [input.text],
               mobiles: [input.to],
            }),
         }
      )

      if (smsIrAccepted(httpStatus, body)) {
         return { ok: true, error: null, credit: null }
      }

      return { ok: false, error: smsFailureOf(httpStatus), credit: null }
   } catch {
      return { ok: false, error: 'SMS_CONNECTION_FAILED', credit: null }
   }
}

/** The live adapter: sms.ir's verify endpoint, unchanged. */
export class LiveSmsProvider implements SmsProvider {
   readonly name = SMS_IR

   async send({
      Mobile,
      TemplateId,
      Parameters,
   }: TransactionalSmsInput): Promise<unknown> {
      const apiKey = await resolveSmsApiKey()
      if (!apiKey) {
         throw new Error(SMS_API_KEY_NOT_CONFIGURED_2)
      }

      const response = await fetch(HTTPS_API_SMS_IR_V1_SEND_VERIFY, {
         method: HTTP_POST_METHOD,
         signal: AbortSignal.timeout(SIGNAL_ABORT_SIGNAL_TIMEO_10000),
         headers: {
            'X-API-KEY': apiKey,
            'Content-Type': JSON_CONTENT_TYPE,
            Accept: JSON_CONTENT_TYPE,
         },
         body: JSON.stringify({
            TemplateId,
            Mobile,
            Parameters,
         }),
      })

      if (!response.ok) {
         const formatSMSDELIVERYFAILEDLine84 = () => {
            const formatted = `SMS_DELIVERY_FAILED:${response.status}` as const
            return formatted
         }
         throw new Error(formatSMSDELIVERYFAILEDLine84())
      }

      return await response.json()
   }
}

/**
 * Render the parameters into something a human can read.
 *
 * sms.ir templates are server-side, so the live adapter never sees the final
 * text. The fake has to render it itself, and it renders `Name: value` pairs
 * rather than inventing a template — a fabricated sentence would look more
 * realistic than it is, and the point of this row is to be read by an operator
 * who needs the exact code.
 */
export function renderSmsBody(input: TransactionalSmsInput) {
   const values = input.Parameters.map((parameter) => {
      const formatParameterNameParameterValueLine102 = () => {
         const formatted = `${parameter.name}: ${parameter.value}` as const
         return formatted
      }
      return formatParameterNameParameterValueLine102()
   }).join(VALUE_)

   const formatLine105 = () => {
      const formatted = ` — ${values}` as const
      return formatted
   }
   const suffix = values ? formatLine105() : ''

   return runtimeT('formatLine88', { value0: input.TemplateId, value1: suffix })
}

/** The recording adapter. */
export class FakeSmsProvider implements SmsProvider {
   readonly name = FAKE

   async send(input: TransactionalSmsInput): Promise<{ delivered: true }> {
      await prisma.capturedMessage.create({
         data: {
            channel: STRING_CHANNEL_SMS,
            recipient: input.Mobile,
            subject: null,
            body: renderSmsBody(input),
            template: String(input.TemplateId),
         },
      })

      return { delivered: true }
   }
}

/** Newest captured SMS, for the admin screen and for tests. */
export async function readCapturedSms(
   limit = EXPORT_ASYNC_FUNCTION_REA_50
): Promise<SmsMessage[]> {
   const rows = await prisma.capturedMessage.findMany({
      where: { channel: STRING_CHANNEL_SMS },
      orderBy: { createdAt: SORT_DESCENDING },
      take: limit,
      select: {
         id: true,
         recipient: true,
         body: true,
         template: true,
         createdAt: true,
      },
   })

   return rows
}
