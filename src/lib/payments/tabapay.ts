import prisma from '@/lib/prisma'
import {
   type SettingSecretPurpose,
   decryptSettingSecret,
} from '@/lib/settings-crypto'
import { resolveSiteUrl } from '@/lib/site-url'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'

const TABAPAY_CREATE_FAILED_2 = 'TABAPAY_CREATE_FAILED' as const

const PERSIAN_LOCALE = 'fa' as const
const API_CONST_API_T_CREATE_TRANS = 'api' as const
const TRUE = 'true' as const
const FALSE = 'false' as const
const PRODUCTION = 'production' as const
const TABAPAY_NOT_CONFIGURED_2 = 'TABAPAY_NOT_CONFIGURED' as const
const PAYMENT_PROVIDER_DISABLED_2 = 'PAYMENT_PROVIDER_DISABLED' as const
const LIMIT_100000 = 100_000
const LIMIT_500000000 = 500_000_000
const HTTP_POST_METHOD = 'POST' as const
const TABAPAY_HTTP_ERROR_2 = 'TABAPAY_HTTP_ERROR' as const
const TABAPAY_AMOUNT_OUT_OF_RANGE_2 = 'TABAPAY_AMOUNT_OUT_OF_RANGE' as const
const TABAPAY_ORDER_DESCRIPTION = 'tabapayOrderDescription' as const
const FAILED = 'failed' as const
const SUCCESS = 'success' as const
const TABAPAY_CREATE_UNCONFIRMED_2 = 'TABAPAY_CREATE_UNCONFIRMED' as const
const HTTPS = 'https:' as const
const API_TABAPAY_IR = 'api.tabapay.ir' as const
const TABAPAY_INVALID_PAYMENT_URL_2 = 'TABAPAY_INVALID_PAYMENT_URL' as const
const TABAPAY_VERIFICATION_MISMATCH_2 = 'TABAPAY_VERIFICATION_MISMATCH' as const
const TABAPAY_VERIFICATION_UNCONFIRMED_2 =
   'TABAPAY_VERIFICATION_UNCONFIRMED' as const

const apiT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: API_CONST_API_T_CREATE_TRANS,
})

/* The canonical identity of the gateway row. Title is unique too, but titles
   are display strings and drift ("TabaPay" vs "Tabapay"); `code` is the stable
   key every module must resolve the provider by. */
export const TABAPAY_PROVIDER_CODE = 'tabapay'

/** The AAD the stored merchant key is bound to (see `settings-crypto`). */
export const TABAPAY_SECRET_PURPOSE: SettingSecretPurpose = {
   table: 'PaymentProvider',
   idColumn: 'code',
   id: TABAPAY_PROVIDER_CODE,
   column: 'credentialsEncrypted',
}

/** Every outbound gateway call is bounded, like the SMS gateway is. */
export const TABAPAY_TIMEOUT_MS = 10_000

/**
 * Sandbox mode is explicit, and never a production default.
 *
 * `settings.sandbox` used to default to *on* (`!== false`), so a provider row
 * whose settings were written by an older panel — or by an operator adding the
 * gateway by title — routed live shoppers to the sandbox. A sandbox payment
 * settles locally and marks a real order paid, which is a free order.
 *
 * The order of precedence is:
 *   1. `TABAPAY_SANDBOX=true|false` — the only explicit, deploy-time switch.
 *   2. In production: live. A sandbox run there requires case 1.
 *   3. Otherwise: the database setting (the admin panel always writes it).
 */
export function isSandboxEnabled(
   settings: ProviderSettings,
   nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
   /* An explicit environment switch wins: it is the only way to select
      sandbox in production, and the way to pin live mode everywhere. */
   const explicit = process.env.TABAPAY_SANDBOX
   if (explicit === TRUE) return true
   if (explicit === FALSE) return false

   /* Production never falls back to sandbox from a database default. */
   if (nodeEnv === PRODUCTION) return false

   return settings.sandbox === true
}

interface TabapayResponse {
   responseCode?: number
   status?: string
   message?: string
   token?: string
   url?: string
   amount?: number
   hashedCardNumber?: string
}

type ProviderSettings = Record<string, string | number | boolean>

/** `settings` is free-form JSON; only known keys may be read from it. */
export function providerSettings(value: unknown): ProviderSettings {
   if (!value || typeof value !== 'object' || Array.isArray(value)) return {}

   return value as ProviderSettings
}

async function getConfig(requireActive = true) {
   const provider = await prisma.paymentProvider.findUnique({
      where: { code: TABAPAY_PROVIDER_CODE },
      select: { isActive: true, settings: true, credentialsEncrypted: true },
   })

   if (!provider) throw new Error(TABAPAY_NOT_CONFIGURED_2)
   if (requireActive && !provider.isActive)
      throw new Error(PAYMENT_PROVIDER_DISABLED_2)
   if (!provider.credentialsEncrypted) throw new Error(TABAPAY_NOT_CONFIGURED_2)

   const merchantKey = decryptSettingSecret(
      provider.credentialsEncrypted,
      TABAPAY_SECRET_PURPOSE
   )
   const sandbox = isSandboxEnabled(providerSettings(provider.settings))
   /* Shared resolver, so the callback URL matches the canonical origin used by
      metadata and the sitemap even when only one of the env names is set. */
   const appUrl = resolveSiteUrl()
   const api = 'https://api.tabapay.ir/v1'

   const formatApiSandboxCreate = () => {
      const formatted = `${api}/sandbox/create` as const
      return formatted
   }
   const formatApiCreate = () => {
      const formatted = `${api}/create` as const
      return formatted
   }
   const formatApiSandboxVerify = () => {
      const formatted = `${api}/sandbox/verify` as const
      return formatted
   }
   const formatApiVerify = () => {
      const formatted = `${api}/verify` as const
      return formatted
   }
   return {
      merchantKey,
      sandbox,
      appUrl,
      createUrl: sandbox ? formatApiSandboxCreate() : formatApiCreate(),
      verifyUrl: sandbox ? formatApiSandboxVerify() : formatApiVerify(),
   }
}

export function validateTabapayConfiguration() {
   return Promise.resolve(getConfig())
}

export function isTabapayAmountValid(amountRial: number) {
   return (
      Number.isSafeInteger(amountRial) &&
      amountRial >= LIMIT_100000 &&
      amountRial <= LIMIT_500000000
   )
}

async function postForm(
   url: string,
   merchantKey: string,
   fields: Record<string, string>
) {
   const form = new FormData()
   for (const [key, value] of Object.entries(fields)) form.set(key, value)

   const formatBearerMerchantKey = () => {
      const formatted = `Bearer ${merchantKey}` as const
      return formatted
   }
   const response = await fetch(url, {
      method: HTTP_POST_METHOD,
      headers: { authorization: formatBearerMerchantKey() },
      body: form,
      /* A gateway that never answers must not hold a checkout request (and its
         reserved stock) open until the platform kills the function. */
      signal: AbortSignal.timeout(TABAPAY_TIMEOUT_MS),
   })

   if (!response.ok) throw new Error(TABAPAY_HTTP_ERROR_2)

   return (await response.json()) as TabapayResponse
}

export async function createTabapayPayment(input: {
   amountRial: number
   orderNumber: number
   mobile?: string
}) {
   const config = await getConfig()
   if (!isTabapayAmountValid(input.amountRial)) {
      throw new Error(TABAPAY_AMOUNT_OUT_OF_RANGE_2)
   }

   const formatConfigAppUrlApiPaymentsTabapayCallback = () => {
      const formatted =
         `${config.appUrl}/api/payments/tabapay/callback` as const
      return formatted
   }
   const result = await postForm(config.createUrl, config.merchantKey, {
      amount: String(input.amountRial),
      callbackURL: formatConfigAppUrlApiPaymentsTabapayCallback(),
      description: apiT(TABAPAY_ORDER_DESCRIPTION, {
         orderNumber: String(input.orderNumber),
      }),
      additionalData: JSON.stringify({ orderNumber: input.orderNumber }),
      ...(input.mobile && /^09\d{9}$/.test(input.mobile)
         ? { mobile: input.mobile }
         : {}),
   })

   if (result.status === FAILED) {
      const formatTabapayCreateRejectedResultMessageTabapayC = () => {
         const formatted =
            `TABAPAY_CREATE_REJECTED:${result.message || TABAPAY_CREATE_FAILED_2}` as const
         return formatted
      }
      throw new Error(formatTabapayCreateRejectedResultMessageTabapayC())
   }
   if (
      result.status !== SUCCESS ||
      result.responseCode !== 1 ||
      !result.token ||
      !result.url
   ) {
      throw new Error(TABAPAY_CREATE_UNCONFIRMED_2)
   }

   const paymentUrl = new URL(result.url)
   if (
      paymentUrl.protocol !== HTTPS ||
      paymentUrl.hostname !== API_TABAPAY_IR
   ) {
      throw new Error(TABAPAY_INVALID_PAYMENT_URL_2)
   }

   return { token: result.token, paymentUrl: paymentUrl.toString() }
}

export async function verifyTabapayPayment(input: {
   token: string
   amountRial: number
}) {
   /* Existing in-flight payments stay verifiable after new ones are disabled:
      the callback still has to settle or release the reservation. */
   const config = await getConfig(false)
   const result = await postForm(config.verifyUrl, config.merchantKey, {
      token: input.token,
      amount: String(input.amountRial),
   })

   if (result.status === SUCCESS && result.responseCode === 1) {
      if (result.token !== input.token || result.amount !== input.amountRial) {
         throw new Error(TABAPAY_VERIFICATION_MISMATCH_2)
      }
      return true
   }

   /* Only a provider response explicitly marked "failed" is definitive.
      "error", missing fields, malformed JSON and transport failures are
      ambiguous and must not release a stock reservation. */
   if (result.status === FAILED && typeof result.responseCode === 'number') {
      return false
   }

   throw new Error(TABAPAY_VERIFICATION_UNCONFIRMED_2)
}
