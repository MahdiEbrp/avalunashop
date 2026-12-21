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

/** The live adapter: sms.ir's verify endpoint, unchanged. */
export class LiveSmsProvider implements SmsProvider {
   readonly name = SMS_IR

   async send({
      Mobile,
      TemplateId,
      Parameters,
   }: TransactionalSmsInput): Promise<unknown> {
      const apiKey = process.env.SMS_API_KEY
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
