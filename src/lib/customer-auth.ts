import { hashPassword, verifyPassword } from '@/lib/password'
import type { PasswordProblem } from '@/lib/password-policy'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { NextResponse } from 'next/server'

/**
 * Shared pieces of the customer username + password door
 * (`/api/auth/password/*`). Server-only: it imports the Argon2 binding.
 *
 * The credential column is `customerPasswordHash`, never the admin
 * `passwordHash` — the two doors share a table, not a secret.
 */

const FAIL = 'fail' as const
const AUTH_NAMESPACE = 'auth' as const

const authT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: AUTH_NAMESPACE,
})

/** Machine code plus the Persian sentence the form can show as-is. */
export function customerAuthError(
   status: number,
   code: string,
   message: string
) {
   return NextResponse.json({ status: FAIL, message, code }, { status })
}

export const PASSWORD_PROBLEM: Record<
   PasswordProblem,
   { code: string; message: string }
> = {
   too_short: {
      code: 'PASSWORD_TOO_SHORT',
      message: authT('passwordTooShort'),
   },
   too_long: {
      code: 'PASSWORD_TOO_LONG',
      message: authT('passwordTooLong'),
   },
   mismatch: {
      code: 'PASSWORD_MISMATCH',
      message: authT('passwordMismatch'),
   },
}

/* Hashed once, at first use, from a value nobody knows: an unknown username
   must spend the same CPU as a wrong password for a known one, without a
   hash literal living in the source. Mirrors the admin password route. */
let dummyPasswordHash: Promise<string> | null = null

export function spendCustomerVerificationTime(): Promise<boolean> {
   dummyPasswordHash ??= hashPassword(`dummy-${crypto.randomUUID()}`)

   return dummyPasswordHash.then((digest) => verifyPassword(digest, '?'))
}
