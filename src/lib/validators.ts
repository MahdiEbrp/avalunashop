const MIN_EMAIL_LENGTH = 5
const MAX_EMAIL_LENGTH = 200
const AT_SIGN = '@' as const
const MAX_EMAIL_LOCAL_LENGTH = 64
const DOT = '.' as const
const CONSECUTIVE_DOTS = '..' as const
const MIN_DOMAIN_LABEL_LENGTH = 2
const MAX_DOMAIN_LABEL_LENGTH = 63
const HYPHEN = '-' as const
const MAX_PHONE_LENGTH = 16

/**
 * Linear-time contact validators with bounded input length (zero backtracking / ReDoS risk).
 */

const SIMPLE_ASCII_TOKEN = /^[a-zA-Z0-9._+-]+$/
const DOMAIN_LABEL = /^[a-zA-Z0-9-]+$/
const ALPHA_TLD = /^[a-zA-Z]{2,24}$/
const IRANIAN_MOBILE_OR_LANDLINE = /^0\d{9,10}$/

export function isEmailValid(value: string): boolean {
   if (
      !value ||
      value.length < MIN_EMAIL_LENGTH ||
      value.length > MAX_EMAIL_LENGTH
   )
      return false

   const atIndex = value.indexOf(AT_SIGN)
   if (atIndex <= 0 || atIndex !== value.lastIndexOf(AT_SIGN)) return false

   const local = value.slice(0, atIndex)
   const domain = value.slice(atIndex + 1)
   if (local.length > MAX_EMAIL_LOCAL_LENGTH || !SIMPLE_ASCII_TOKEN.test(local))
      return false
   if (
      local.startsWith(DOT) ||
      local.endsWith(DOT) ||
      local.includes(CONSECUTIVE_DOTS)
   ) {
      return false
   }

   const labels = domain.split(DOT)
   const tld = labels.at(-1)
   if (labels.length < MIN_DOMAIN_LABEL_LENGTH || !tld || !ALPHA_TLD.test(tld))
      return false

   return labels.every(
      (label) =>
         label.length > 0 &&
         label.length <= MAX_DOMAIN_LABEL_LENGTH &&
         !label.startsWith(HYPHEN) &&
         !label.endsWith(HYPHEN) &&
         DOMAIN_LABEL.test(label)
   )
}

export function isIranianPhoneNumberValid(phoneNumber: string): boolean {
   if (!phoneNumber || phoneNumber.length > MAX_PHONE_LENGTH) return false
   return IRANIAN_MOBILE_OR_LANDLINE.test(phoneNumber)
}
