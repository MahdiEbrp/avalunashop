import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

/**
 * Customer username rules, shared by the browser and the server.
 *
 * Kept client-safe on purpose — no Argon2 import — so the login form, the
 * profile security section and the admin user forms can validate with the
 * exact rule the API enforces, the same split `password-policy.ts` makes.
 *
 * Latin only, lower-case: a username is typed on any keyboard and read back
 * over the phone by support, and one spelling per account is what makes the
 * unique index meaningful. Normalisation (trim + lower-case) happens before
 * validation everywhere, so `Sara.Shop` and `sara.shop` are one account.
 */

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_username' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 32
export const USERNAME_PATTERN = /^[a-z0-9_.-]{3,32}$/

export const INVALID_USERNAME_MESSAGE = runtimeT('invalidUsername')
export const USERNAME_TAKEN_MESSAGE = runtimeT('usernameTaken')

/** The one spelling a username is stored and looked up by. */
export function normalizeUsername(value: string): string {
   return value.trim().toLowerCase()
}

export function isValidUsername(value: string): boolean {
   return USERNAME_PATTERN.test(normalizeUsername(value))
}

/**
 * The Persian validation message for a username, or `null` when it is valid.
 * Normalises first, so callers may pass raw form input.
 */
export function validateUsername(value: string): string | null {
   return isValidUsername(value) ? null : INVALID_USERNAME_MESSAGE
}
