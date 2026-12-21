import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'

const LIMIT_5 = 5
const LIMIT_60000 = 60_000
const LIMIT_10 = 10
const ZERO_STRING = '0' as const
const LIMIT_32 = 32
const OTP_PEPPER_MUST_BE_SET_TO_AT_LEAST_32_CHARACTERS =
   'OTP_PEPPER must be set to at least 32 characters' as const
const SHA256 = 'sha256' as const
const HEX_DIGEST_HEX = 'hex' as const

/* One-time codes. A 5-digit code with unlimited attempts is a 100k search
   space; a 6-digit code that expires in minutes, stays hashed at rest, and
   is burned after a fixed number of wrong guesses is not. */

export const OTP_LENGTH = 6
export const OTP_TTL_MS = LIMIT_5 * LIMIT_60000
export const OTP_RESEND_COOLDOWN_MS = 60_000
export const OTP_MAX_ATTEMPTS = 5
export const OTP_PATTERN = /^\d{6}$/

export interface OtpChallenge {
   otpHash: string | null
   otpExpiresAt: Date | null
   otpAttempts: number
}

export function generateOtp(): string {
   return String(randomInt(0, LIMIT_10 ** OTP_LENGTH)).padStart(
      OTP_LENGTH,
      ZERO_STRING
   )
}

function otpPepper(): string {
   const pepper = process.env.OTP_PEPPER
   if (!pepper || pepper.length < LIMIT_32) {
      throw new Error(OTP_PEPPER_MUST_BE_SET_TO_AT_LEAST_32_CHARACTERS)
   }
   return pepper
}

/* The identifier is part of the MAC input, so a hash lifted from one account
   cannot be replayed against another. The pepper lives outside the database. */
export function hashOtp(identifier: string, code: string): string {
   const formatIdentifierCode = () => {
      const formatted = `${identifier}:${code}` as const
      return formatted
   }
   return createHmac(SHA256, otpPepper())
      .update(formatIdentifierCode())
      .digest(HEX_DIGEST_HEX)
}

export function otpMatches(
   storedHash: string,
   identifier: string,
   code: string
): boolean {
   const expected = Buffer.from(storedHash, HEX_DIGEST_HEX)
   const actual = Buffer.from(hashOtp(identifier, code), HEX_DIGEST_HEX)

   return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Column values for a freshly issued code. Plaintext is never persisted. */
export function otpFields(identifier: string, code: string, now = Date.now()) {
   return {
      otpHash: hashOtp(identifier, code),
      otpExpiresAt: new Date(now + OTP_TTL_MS),
      otpAttempts: 0,
   }
}

/** A code issued less than the cooldown ago. Expiry is issue time + TTL. */
export function isOtpCoolingDown(
   expiresAt: Date | null,
   now = Date.now()
): boolean {
   if (!expiresAt) return false

   return expiresAt.getTime() - OTP_TTL_MS + OTP_RESEND_COOLDOWN_MS > now
}

/**
 * Whether a stored challenge can still accept a guess.
 *
 * The refinement widens the three fields that are known to be non-null and
 * leaves the rest of the row (`id`, `isBanned`, …) exactly as the caller
 * selected it, so a route can use the primary key it just read.
 */
export type UsableOtpChallenge<T extends OtpChallenge = OtpChallenge> = T & {
   otpHash: string
   otpExpiresAt: Date
}

export function isOtpUsable<T extends OtpChallenge>(
   challenge: T,
   now = Date.now()
): challenge is UsableOtpChallenge<T> {
   return (
      challenge.otpHash !== null &&
      challenge.otpExpiresAt !== null &&
      challenge.otpExpiresAt.getTime() > now &&
      challenge.otpAttempts < OTP_MAX_ATTEMPTS
   )
}
