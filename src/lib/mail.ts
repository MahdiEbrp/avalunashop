import { type MailConfiguration } from '@/lib/mail-settings'
import prisma from '@/lib/prisma'
import {
   type EmailProvider,
   FakeEmailProvider,
   LiveEmailProvider,
   type OutboundMail,
   resolveMailConfig,
   transportFor,
} from '@/lib/providers/email'
import { type ProviderMode, isFakeAllowed } from '@/lib/providers/mode'

const CONTRACT_LIVE = 'Live' as const
const DEFAULT_VARIANT = 'default' as const
const CONTRACT_EMAIL = 'email' as const
const CONTRACT_FAKE = 'Fake' as const
const CODE_MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED =
   'MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED' as const
const CONTRACT_EAUTH = 'EAUTH' as const
const CODE_SMTP_AUTH_FAILED = 'SMTP_AUTH_FAILED' as const
const CONTRACT_EDNS = 'EDNS' as const
const CONTRACT_ENOTFOUND = 'ENOTFOUND' as const
const CODE_SMTP_HOST_NOT_FOUND = 'SMTP_HOST_NOT_FOUND' as const
const CODE_SMTP_CONNECTION_FAILED = 'SMTP_CONNECTION_FAILED' as const
const CONTRACT_ETLS = 'ETLS' as const
const CODE_SMTP_TLS_FAILED = 'SMTP_TLS_FAILED' as const
const CODE_SMTP_SEND_FAILED = 'SMTP_SEND_FAILED' as const
const CODE_SMTP_RECIPIENT_REJECTED = 'SMTP_RECIPIENT_REJECTED' as const
const CODE_MAIL_TEST_DELIVERY = '[MAIL_TEST_DELIVERY]' as const

export type { OutboundMail } from '@/lib/providers/email'
export { readCapturedEmail } from '@/lib/providers/email'
export { transportFor } from '@/lib/providers/email'

/**
 * The effective configuration: stored row first, then `MAIL_SMTP_*`.
 *
 * Kept exported from here because the install wizard and the settings screen
 * both call it, and neither should reach through the provider layer for a
 * configuration read that has nothing to do with which adapter sends.
 */
export async function resolveMailConfiguration(): Promise<MailConfiguration | null> {
   return await resolveMailConfig()
}

/**
 * Which adapter `sendMail` must use.
 *
 * The mode lives on the same row that holds the SMTP credentials, so an
 * operator switching to the fake sees the credentials sitting right there
 * unused — which is the honest presentation of what `Fake` means.
 */
export async function resolveEmailProvider(
   nodeEnv: string | undefined = process.env.NODE_ENV
): Promise<EmailProvider> {
   let mode: ProviderMode = CONTRACT_LIVE

   try {
      const row = await prisma.mailSetting.findUnique({
         where: { id: DEFAULT_VARIANT },
         select: { mode: true },
      })
      mode = row?.mode ?? CONTRACT_LIVE
   } catch {
      /* An unreadable settings row must not silently switch channel: the live
        adapter raises its own "not configured" error, which is truthful. */
   }

   isFakeAllowed(CONTRACT_EMAIL, mode, nodeEnv)

   return mode === CONTRACT_FAKE
      ? new FakeEmailProvider()
      : new LiveEmailProvider()
}

/**
 * Sends transactional email through the resolved adapter.
 *
 * With `Live` this is Nodemailer with strict TLS verification and zero
 * credential logging, exactly as before. With `Fake` it records the message.
 */
export async function sendMail(message: OutboundMail) {
   const provider = await resolveEmailProvider()

   return provider.send(message)
}

export type MailDeliveryFailure =
   | 'MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED'
   | 'SMTP_AUTH_FAILED'
   | 'SMTP_HOST_NOT_FOUND'
   | 'SMTP_CONNECTION_FAILED'
   | 'SMTP_TLS_FAILED'
   | 'SMTP_RECIPIENT_REJECTED'
   | 'SMTP_SEND_FAILED'

export interface MailDeliveryResult {
   ok: boolean
   /** Where the account that was tried came from. */
   source: 'database' | 'environment' | null
   /** Machine-readable failure; never contains the password or the message. */
   error: MailDeliveryFailure | null
   /** SMTP response code, when the server supplied one. */
   responseCode: number | null
}

/** Socket-level failures that all mean the same thing to the operator. */
const CONNECTION_CODES = new Set(['ETIMEDOUT', 'ECONNECTION', 'ESOCKET'])

function failureOf(error: unknown): MailDeliveryFailure {
   if (error instanceof Error) {
      if (error.message === CODE_MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED) {
         return CODE_MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED
      }

      const code = (error as { code?: unknown }).code

      if (code === CONTRACT_EAUTH) return CODE_SMTP_AUTH_FAILED
      if (code === CONTRACT_EDNS || code === CONTRACT_ENOTFOUND)
         return CODE_SMTP_HOST_NOT_FOUND
      if (CONNECTION_CODES.has(String(code))) {
         return CODE_SMTP_CONNECTION_FAILED
      }
      if (code === CONTRACT_ETLS) return CODE_SMTP_TLS_FAILED
   }

   return CODE_SMTP_SEND_FAILED
}

function responseCodeOf(info: { response?: unknown }): number | null {
   if (typeof info.response !== 'string') return null

   const code = Number.parseInt(info.response, 10)

   return Number.isInteger(code) ? code : null
}

/**
 * Really delivers a message with an explicit configuration and reports what
 * the server said.
 *
 * This is the primitive behind the install wizard's SMTP test. Unlike the
 * admin OTP route — which logs a delivery failure and still answers 200,
 * because answering differently would leak whether an address is an admin —
 * a test must never pretend: a failure is returned as a failure.
 */
/**
 * Opens the SMTP connection and authenticates, without sending anything —
 * Nodemailer's `verify()`. This is the «تست اتصال» button on the
 * «ایمیل و پیامک» screen: it proves host, port, TLS and credentials, and
 * only a pass there unlocks sending a message.
 */
export async function verifyMailConnection(
   configuration: MailConfiguration
): Promise<MailDeliveryResult> {
   try {
      await transportFor(configuration).verify()

      return {
         ok: true,
         source: configuration.source,
         error: null,
         responseCode: null,
      }
   } catch (error) {
      const failure = failureOf(error)
      console.error(CODE_MAIL_TEST_DELIVERY, failure)

      return {
         ok: false,
         source: configuration.source,
         error: failure,
         responseCode: null,
      }
   }
}

export async function deliverTestMail(input: {
   configuration: MailConfiguration
   from: string
   to: string
   subject: string
   html: string
   /** Plain-text alternative; defaults to the subject, as before. */
   text?: string
}): Promise<MailDeliveryResult> {
   try {
      const info = await transportFor(input.configuration).sendMail({
         from: {
            name: input.configuration.fromName ?? input.from,
            address:
               input.configuration.fromAddress ?? input.configuration.user,
         },
         to: input.to,
         subject: input.subject,
         text: input.text ?? input.subject,
         html: input.html,
      })

      if (Array.isArray(info.rejected) && info.rejected.length > 0) {
         return {
            ok: false,
            source: input.configuration.source,
            error: CODE_SMTP_RECIPIENT_REJECTED,
            responseCode: responseCodeOf(info),
         }
      }

      return {
         ok: true,
         source: input.configuration.source,
         error: null,
         responseCode: responseCodeOf(info),
      }
   } catch (error) {
      const failure = failureOf(error)
      console.error(CODE_MAIL_TEST_DELIVERY, failure)

      return {
         ok: false,
         source: input.configuration.source,
         error: failure,
         responseCode: null,
      }
   }
}

/**
 * Delivers a test message using whatever configuration is currently effective
 * (stored row, then environment). Used by the wizard once a configuration has
 * already been persisted.
 */
export async function sendTestMail(input: {
   name: string
   to: string
   subject: string
   html: string
}): Promise<MailDeliveryResult> {
   const configuration = await resolveMailConfiguration()

   if (!configuration) {
      return {
         ok: false,
         source: null,
         error: CODE_MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED,
         responseCode: null,
      }
   }

   return await deliverTestMail({
      configuration,
      from: input.name,
      to: input.to,
      subject: input.subject,
      html: input.html,
   })
}
