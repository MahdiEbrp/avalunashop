/**
 * The «ایمیل و پیامک» settings screen's server side.
 *
 * Storage, deliberately with no new table:
 *
 * - SMTP host/port/TLS/user live on the `MailSetting` singleton — the row
 *   `sendMail` already reads — while the password is the sealed
 *   `smtp-password` AppSetting secret (the install wizard's older sealed
 *   copy on the row itself still wins until this screen replaces it).
 * - Sender name/address, SMS provider and sender line are readable
 *   AppSettings; the SMS API key is the sealed `sms-api-key` secret.
 *
 * A secret is write-only here exactly as on the keys screen: reads report
 * that one exists and where it came from, never its value, and nothing in
 * this module logs a credential.
 *
 * Sending is gated twice. The wizard only unlocks «ارسال پیام» after a
 * passed «تست اتصال», and the send functions below re-run that same test
 * server-side before delivering — a hand-crafted request cannot skip it.
 */
import {
   readSetting,
   readStoredValue,
   sealValue,
   secretDefinition,
} from '@/lib/app-secrets'
import { auditActorRole, recordAudit } from '@/lib/audit'
import {
   type MailDeliveryResult,
   deliverTestMail,
   verifyMailConnection,
} from '@/lib/mail'
import {
   MAIL_SETTING_ID,
   type MailConfiguration,
   assembleMailConfiguration,
   databaseMailConfiguration,
   environmentMailConfiguration,
   isMailPasswordConfigured,
} from '@/lib/mail-settings'
import prisma from '@/lib/prisma'
import { readStoredMailSetting } from '@/lib/providers/email'
import {
   type SmsDeliveryResult,
   resolveSmsApiKey,
   sendSmsText,
   verifySmsConnection,
} from '@/lib/providers/sms'
import { actorRolesOf } from '@/lib/require-permission'

export const SMS_PROVIDER = 'sms.ir' as const

const SMTP_PASSWORD_KEY = 'smtp-password' as const
const MAIL_FROM_NAME_KEY = 'mail-from-name' as const
const MAIL_FROM_ADDRESS_KEY = 'mail-from-address' as const
const SMS_API_KEY_KEY = 'sms-api-key' as const
const SMS_PROVIDER_KEY = 'sms-provider' as const
const SMS_SENDER_KEY = 'sms-sender' as const
const SECRET_SET_ACTION = 'SECRET_SET' as const
const APP_SETTING_ENTITY = 'AppSetting' as const

export type SecretSource = 'database' | 'environment' | 'missing'

export interface EmailConfigView {
   host: string
   port: number | null
   secure: boolean
   user: string
   fromName: string
   fromAddress: string
   passwordConfigured: boolean
   passwordSource: SecretSource
}

export interface SmsConfigView {
   provider: typeof SMS_PROVIDER
   sender: string
   apiKeyConfigured: boolean
   apiKeySource: SecretSource
}

export interface EmailSmsConfigView {
   email: EmailConfigView
   sms: SmsConfigView
}

export interface EmailConfigInput {
   host: string
   port?: number | null
   secure: boolean
   user: string
   /** Absent/empty means "keep the stored secret". */
   password?: string
   fromName?: string
   fromAddress?: string
}

export interface SmsConfigInput {
   provider: typeof SMS_PROVIDER
   sender: string
   /** Absent/empty means "keep the stored secret". */
   apiKey?: string
}

/** Whether an active AppSetting row exists for a key, without unsealing it. */
async function hasActiveRow(key: string): Promise<boolean> {
   try {
      const row = await prisma.appSetting.findUnique({
         where: { key },
         select: { isActive: true },
      })
      return row?.isActive === true
   } catch {
      return false
   }
}

function envPresent(name: string): boolean {
   return Boolean(process.env[name]?.trim())
}

function secretSource(inDatabase: boolean, envName: string): SecretSource {
   if (inDatabase) return 'database'
   return envPresent(envName) ? 'environment' : 'missing'
}

/** The masked configuration the screen renders. No secret value, ever. */
export async function readEmailSmsConfig(): Promise<EmailSmsConfigView> {
   const [row, fromName, fromAddress, sender] = await Promise.all([
      readStoredMailSetting().catch(() => null),
      readSetting(MAIL_FROM_NAME_KEY),
      readSetting(MAIL_FROM_ADDRESS_KEY),
      readSetting(SMS_SENDER_KEY),
   ])
   const [passwordRow, apiKeyRow] = await Promise.all([
      hasActiveRow(SMTP_PASSWORD_KEY),
      hasActiveRow(SMS_API_KEY_KEY),
   ])

   const passwordSource = secretSource(
      isMailPasswordConfigured(row) || passwordRow,
      'MAIL_SMTP_PASS'
   )
   const apiKeySource = secretSource(apiKeyRow, 'SMS_API_KEY')

   const environment = environmentMailConfiguration()

   return {
      email: {
         host: row?.host ?? environment?.host ?? '',
         port: row?.port ?? environment?.port ?? null,
         secure: row?.secure ?? environment?.secure ?? true,
         user: row?.user ?? environment?.user ?? '',
         fromName: fromName ?? '',
         fromAddress: fromAddress ?? '',
         passwordConfigured: passwordSource !== 'missing',
         passwordSource,
      },
      sms: {
         /* Only sms.ir has an adapter, so that is what is reported and
            used, whatever an older row may name. */
         provider: SMS_PROVIDER,
         sender: sender ?? '',
         apiKeyConfigured: apiKeySource !== 'missing',
         apiKeySource,
      },
   }
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

/** Upserts one declared AppSetting inside the caller's transaction. */
async function writeSetting(
   tx: Tx,
   key: string,
   value: string,
   actorId: string
): Promise<void> {
   const definition = secretDefinition(key)
   const isSecret = definition?.kind === 'secret'
   const stamped = {
      isActive: true,
      isSystem: true,
      updatedBy: actorId,
      valueUpdatedAt: new Date(),
   }
   const stored = isSecret
      ? { value: null, valueEncrypted: sealValue(key, value) }
      : { value, valueEncrypted: null }

   await tx.appSetting.upsert({
      where: { key },
      create: {
         key,
         label: definition?.label ?? key,
         group: definition?.group ?? 'general',
         kind: isSecret ? 'Secret' : 'Setting',
         ...stored,
         ...stamped,
      },
      update: { ...stored, ...stamped },
   })
}

/**
 * Saves the SMTP configuration. A typed password is sealed into the
 * `smtp-password` AppSetting and the row's older sealed copy is cleared, so
 * exactly one credential is ever in force; a blank password keeps whatever
 * secret is already stored.
 */
export async function saveEmailConfig(
   input: EmailConfigInput,
   actorId: string,
   actorRoles?: readonly string[]
): Promise<void> {
   const roles = await actorRolesOf(actorId, actorRoles)
   const password = input.password?.trim() ? input.password : undefined

   await prisma.$transaction(async (tx) => {
      await tx.mailSetting.upsert({
         where: { id: MAIL_SETTING_ID },
         create: {
            id: MAIL_SETTING_ID,
            host: input.host.trim(),
            port: input.port ?? null,
            secure: input.secure,
            user: input.user.trim(),
            passwordEncrypted: null,
            passwordUpdatedAt: password ? new Date() : null,
         },
         update: {
            host: input.host.trim(),
            port: input.port ?? null,
            secure: input.secure,
            user: input.user.trim(),
            ...(password
               ? { passwordEncrypted: null, passwordUpdatedAt: new Date() }
               : {}),
         },
      })
      if (password) {
         await writeSetting(tx, SMTP_PASSWORD_KEY, password, actorId)
      }
      await writeSetting(
         tx,
         MAIL_FROM_NAME_KEY,
         input.fromName?.trim() ?? '',
         actorId
      )
      await writeSetting(
         tx,
         MAIL_FROM_ADDRESS_KEY,
         input.fromAddress?.trim() ?? '',
         actorId
      )
      await recordAudit(tx, {
         actorId,
         actorRole: auditActorRole(roles),
         action: SECRET_SET_ACTION,
         entityType: APP_SETTING_ENTITY,
         entityId: SMTP_PASSWORD_KEY,
         metadata: {
            channel: 'email',
            host: input.host.trim(),
            user: input.user.trim(),
            rotated: Boolean(password),
         },
      })
   })
}

/** Saves the SMS configuration; a blank API key keeps the stored secret. */
export async function saveSmsConfig(
   input: SmsConfigInput,
   actorId: string,
   actorRoles?: readonly string[]
): Promise<void> {
   const roles = await actorRolesOf(actorId, actorRoles)
   const apiKey = input.apiKey?.trim() ? input.apiKey.trim() : undefined

   await prisma.$transaction(async (tx) => {
      await writeSetting(tx, SMS_PROVIDER_KEY, input.provider, actorId)
      await writeSetting(tx, SMS_SENDER_KEY, input.sender.trim(), actorId)
      if (apiKey) {
         await writeSetting(tx, SMS_API_KEY_KEY, apiKey, actorId)
      }
      await recordAudit(tx, {
         actorId,
         actorRole: auditActorRole(roles),
         action: SECRET_SET_ACTION,
         entityType: APP_SETTING_ENTITY,
         entityId: SMS_API_KEY_KEY,
         metadata: {
            channel: 'sms',
            provider: input.provider,
            sender: input.sender.trim(),
            rotated: Boolean(apiKey),
         },
      })
   })
}

/**
 * The SMTP configuration a test/send should use for the values on screen:
 * exactly what was typed, else the typed account with its stored secret
 * (only when the username still matches the stored row, so one account's
 * secret is never tried against another), else the effective stored or
 * environment configuration.
 */
type StoredMailRow = Awaited<ReturnType<typeof readStoredMailSetting>>

/** The typed account with its stored secret, when the username matches. */
async function typedWithStoredSecret(
   input: EmailConfigInput,
   row: StoredMailRow,
   sender: Partial<MailConfiguration>
): Promise<MailConfiguration | null> {
   if (row?.user !== input.user.trim() || !row) return null

   const sealed = databaseMailConfiguration({
      ...row,
      host: input.host,
      port: input.port ?? row.port,
      secure: input.secure,
   })
   if (sealed) return { ...sealed, ...sender }

   const storedPassword = await readStoredValue(SMTP_PASSWORD_KEY)
   if (!storedPassword) return null

   const assembled = assembleMailConfiguration(
      { host: input.host, port: input.port ?? null, secure: input.secure },
      input.user,
      storedPassword,
      'database'
   )
   return assembled ? { ...assembled, ...sender } : null
}

/** Exactly what was typed, password included. */
function typedConfiguration(
   input: EmailConfigInput,
   sender: Partial<MailConfiguration>
): MailConfiguration | null {
   if (!input.password?.trim()) return null

   const typed = assembleMailConfiguration(
      { host: input.host, port: input.port ?? null, secure: input.secure },
      input.user,
      input.password,
      'database'
   )
   return typed ? { ...typed, ...sender } : null
}

/** The stored row with whichever sealed secret is in force, else the env. */
async function storedConfiguration(
   row: StoredMailRow
): Promise<MailConfiguration | null> {
   const sealed = databaseMailConfiguration(row)
   if (sealed) return sealed

   if (row?.user) {
      const storedPassword = await readStoredValue(SMTP_PASSWORD_KEY)
      if (storedPassword) {
         const assembled = assembleMailConfiguration(
            row,
            row.user,
            storedPassword,
            'database'
         )
         if (assembled) return assembled
      }
   }

   return environmentMailConfiguration()
}

export async function resolveTypedMailConfiguration(
   input?: EmailConfigInput
): Promise<MailConfiguration | null> {
   const row = await readStoredMailSetting().catch(() => null)

   if (!input) return await storedConfiguration(row)

   const sender: Partial<MailConfiguration> = {
      ...(input.fromName?.trim() ? { fromName: input.fromName.trim() } : {}),
      ...(input.fromAddress?.trim()
         ? { fromAddress: input.fromAddress.trim() }
         : {}),
   }

   return (
      typedConfiguration(input, sender) ??
      (await typedWithStoredSecret(input, row, sender))
   )
}

const NOT_CONFIGURED_MAIL: MailDeliveryResult = {
   ok: false,
   source: null,
   error: 'MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED',
   responseCode: null,
}

/** «تست اتصال» for email: authenticate, send nothing. */
export async function testEmailConnection(
   input?: EmailConfigInput
): Promise<MailDeliveryResult> {
   const configuration = await resolveTypedMailConfiguration(input)
   if (!configuration) return NOT_CONFIGURED_MAIL

   return await verifyMailConnection(configuration)
}

function escapeHtml(text: string): string {
   return text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
}

/**
 * «ارسال پیام» for email. The connection test runs again here, server-side,
 * so the wizard's gating is a convenience and not the only lock.
 */
export async function sendEmailMessage(input: {
   config?: EmailConfigInput
   to: string
   subject: string
   body: string
}): Promise<MailDeliveryResult> {
   const configuration = await resolveTypedMailConfiguration(input.config)
   if (!configuration) return NOT_CONFIGURED_MAIL

   const tested = await verifyMailConnection(configuration)
   if (!tested.ok) return tested

   const paragraphs = input.body
      .split(/\n{2,}/)
      .map((part) => `<p>${escapeHtml(part).replaceAll('\n', '<br />')}</p>`)
      .join('')

   return await deliverTestMail({
      configuration,
      from: configuration.fromName ?? input.subject,
      to: input.to,
      subject: input.subject,
      text: input.body,
      html: `<div dir="rtl">${paragraphs}</div>`,
   })
}

/** The API key a test/send should use: typed, else the stored secret. */
async function resolveTypedSmsApiKey(
   input?: SmsConfigInput
): Promise<string | null> {
   if (input?.apiKey?.trim()) return input.apiKey.trim()

   return await resolveSmsApiKey()
}

const NOT_CONFIGURED_SMS: SmsDeliveryResult = {
   ok: false,
   error: 'SMS_API_KEY_NOT_CONFIGURED',
   credit: null,
}

/** «تست اتصال» for SMS: authenticate by reading the account credit. */
export async function testSmsConnection(
   input?: SmsConfigInput
): Promise<SmsDeliveryResult> {
   const apiKey = await resolveTypedSmsApiKey(input)
   if (!apiKey) return NOT_CONFIGURED_SMS

   return await verifySmsConnection(apiKey)
}

/**
 * «ارسال پیام» for SMS, with the same server-side re-test as email. The
 * sender line comes from the screen when given, else the stored setting.
 */
export async function sendSmsMessage(input: {
   config?: SmsConfigInput
   to: string
   text: string
}): Promise<SmsDeliveryResult> {
   const apiKey = await resolveTypedSmsApiKey(input.config)
   if (!apiKey) return NOT_CONFIGURED_SMS

   const tested = await verifySmsConnection(apiKey)
   if (!tested.ok) return tested

   const storedSender = await readSetting(SMS_SENDER_KEY)
   const sender = input.config?.sender.trim() || storedSender?.trim() || ''
   if (!sender) {
      return { ok: false, error: 'SMS_SENDER_INVALID', credit: null }
   }

   return await sendSmsText({ apiKey, sender, to: input.to, text: input.text })
}
