/* Persian (۰-۹) and Arabic-Indic (٠-٩) digits, as typed on Persian and Arabic
   keyboards, mapped to ASCII so OTP and phone checks see plain digits. */
const DIGIT_COUNT = 10
const PERSIAN_ZERO_CODEPOINT = 0x06_F0
const ARABIC_INDIC_ZERO_CODEPOINT = 0x06_60
const digitsFromZero = (zero: number) =>
   Array.from({ length: DIGIT_COUNT }, (_, digit) =>
      String.fromCodePoint(zero + digit)
   ).join('')
const PERSIAN_DIGITS = digitsFromZero(PERSIAN_ZERO_CODEPOINT)
const ARABIC_INDIC_DIGITS = digitsFromZero(ARABIC_INDIC_ZERO_CODEPOINT)

export function toLatinDigits(input: string): string {
   return input.replaceAll(/[۰-۹٠-٩]/g, (digit) => {
      const persian = PERSIAN_DIGITS.indexOf(digit)

      if (persian === -1) return String(ARABIC_INDIC_DIGITS.indexOf(digit))

      return String(persian)
   })
}

/* Request bodies are untyped. Accept strings and numbers, and turn anything
   else into an empty string so later validation rejects it. */
export function digitsOf(value: unknown): string {
   if (typeof value === 'string') return toLatinDigits(value)
   if (typeof value === 'number') return String(value)

   return ''
}

/**
 * Parse an integer typed on a Persian keyboard: Persian/Arabic digits and
 * thousand separators (`,` `٬` spaces) are accepted. Returns null for empty
 * or invalid input so callers show a validation error instead of silently
 * treating `Number('') === 0` or `Number('۵۰۰٬۰۰۰') === NaN` as a value.
 */
export function parseLocalizedInteger(input: string): number | null {
   const cleaned = toLatinDigits(input)
      .replaceAll(/[,٬\s]/g, '')
      .trim()
   if (!/^\d+$/.test(cleaned)) return null
   const value = Number(cleaned)
   return Number.isSafeInteger(value) ? value : null
}
