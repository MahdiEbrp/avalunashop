import { toLatinDigits } from '@/lib/digits'
import { resolveLocation } from '@/lib/geography'
import { z } from 'zod'

const IRAN_PHONE_PREFIX = '+98' as const
const TRIPLE_COUNT = 3
const IRAN_INTERNATIONAL_PREFIX = '0098' as const
const LIMIT_4 = 4
const IRAN_COUNTRY_CODE = '98' as const
const LIMIT_12 = 12
const PAIR_COUNT = 2
const ZERO_STRING = '0' as const
const HTTP_OK_STATUS = 200
const LIMIT_80 = 80
const LIMIT_800 = 800
const LIMIT_32 = 32
const CUSTOM = 'custom' as const
const CITY = 'city' as const
const LIMIT_5 = 5
const ADDRESS = 'address' as const
const PHONE = 'phone' as const
const POSTAL_CODE = 'postalCode' as const

/**
 * Iranian delivery addresses.
 *
 * The fields customers type come from a Persian or Arabic keyboard, so the
 * numbers may be ۰۹۱۲… or ٠٩١٢…, with spaces, dashes, parentheses or a `+98`
 * prefix. Storing whatever was typed means two addresses for the same person
 * never match and a carrier API that expects `09xxxxxxxxx` rejects both. Every
 * address therefore passes through this module, on the client (for immediate
 * feedback) and again on the server (because a request body is not trustworthy).
 */

export const MAX_ADDRESSES_PER_USER = 20

/** `09` + 9 digits — the only shape an Iranian mobile can be delivered to. */
const IRANIAN_MOBILE = /^09\d{9}$/

/** Iranian postal codes are exactly ten digits (e.g. 1234567890). */
const IRANIAN_POSTAL_CODE = /^\d{10}$/

/** Keep Persian/Arabic letters, digits and spaces; drop brackets and dashes. */
const PHONE_NOISE = /[\s\-().\u200C]/g

/**
 * Normalize a mobile number to `09xxxxxxxxx`.
 *
 * Returns an empty string when the input can never be an Iranian mobile, so the
 * caller reports one validation error instead of guessing at intent.
 */
export function normalizeIranianMobile(raw: unknown): string {
   if (typeof raw !== 'string') return ''

   const digits = toLatinDigits(raw).replaceAll(PHONE_NOISE, '')

   /* +98…, 0098… and 98… all mean the same subscriber as 0… */
   let national = digits
   if (national.startsWith(IRAN_PHONE_PREFIX)) national = national.slice(TRIPLE_COUNT)
   else if (national.startsWith(IRAN_INTERNATIONAL_PREFIX)) national = national.slice(LIMIT_4)
   else if (national.startsWith(IRAN_COUNTRY_CODE) && national.length === LIMIT_12) {
      national = national.slice(PAIR_COUNT)
   }

   const formatValue_0National = () => {
      const formatted = `0${national}` as const
      return formatted
   }
   if (!national.startsWith(ZERO_STRING)) national = formatValue_0National()

   return IRANIAN_MOBILE.test(national) ? national : ''
}

/** Normalize a postal code to ten ASCII digits; empty string when invalid. */
export function normalizeIranianPostalCode(raw: unknown): string {
   if (typeof raw !== 'string' && typeof raw !== 'number') return ''

   const digits = toLatinDigits(String(raw)).replaceAll(/[\s-]/g, '')

   return IRANIAN_POSTAL_CODE.test(digits) ? digits : ''
}

/**
 * Collapse the whitespace Persian text arrives with (ZWNJ runs, multiple
 * spaces, leading/trailing blanks) without changing the words themselves.
 */
export function normalizePersianText(raw: unknown): string {
   if (typeof raw !== 'string') return ''

   return raw.replaceAll(/\s+/g, ' ').trim()
}

/** Per-field machine codes; the UI maps each to a Persian message. */
export const ADDRESS_FIELD_ERRORS = {
   city: 'INVALID_CITY',
   address: 'INVALID_ADDRESS_LINE',
   phone: 'INVALID_IRANIAN_MOBILE',
   postalCode: 'INVALID_IRANIAN_POSTAL_CODE',
} as const

/**
 * Bound the raw input before anything else touches it (a body is untrusted and
 * could be megabytes), then normalize once in a single transform. Doing the
 * normalization inside `z.preprocess` per field loses the field paths that the
 * API needs to report which input was wrong.
 */
const rawAddressSchema = z.object({
   city: z.string().max(HTTP_OK_STATUS),
   cityId: z.string().max(LIMIT_80).optional(),
   provinceId: z.string().max(LIMIT_80).optional(),
   address: z.string().max(LIMIT_800),
   phone: z.string().max(LIMIT_32),
   postalCode: z.string().max(LIMIT_32),
})

/**
 * The single address schema used by `POST /api/addresses` and `PATCH
 * /api/addresses/[addressId]`.
 *
 * `country` is not accepted here: it is always Iran (`IRI`), and a request body
 * must not be able to change it.
 */
export const addressInputSchema = rawAddressSchema
   .transform((raw) => ({
      ...resolveLocation(raw),
      city: resolveLocation(raw)?.city ?? '',
      address: normalizePersianText(raw.address),
      phone: normalizeIranianMobile(raw.phone),
      postalCode: normalizeIranianPostalCode(raw.postalCode),
   }))
   .superRefine((value, ctx) => {
      if (value.city.length === 0 || value.city.length > LIMIT_80) {
         ctx.addIssue({
            code: CUSTOM,
            path: [CITY],
            message: ADDRESS_FIELD_ERRORS.city,
         })
      }
      /* Landmarks and street names need room; two characters is never an address. */
      if (value.address.length < LIMIT_5) {
         ctx.addIssue({
            code: CUSTOM,
            path: [ADDRESS],
            message: ADDRESS_FIELD_ERRORS.address,
         })
      }
      if (value.phone === '') {
         ctx.addIssue({
            code: CUSTOM,
            path: [PHONE],
            message: ADDRESS_FIELD_ERRORS.phone,
         })
      }
      if (value.postalCode === '') {
         ctx.addIssue({
            code: CUSTOM,
            path: [POSTAL_CODE],
            message: ADDRESS_FIELD_ERRORS.postalCode,
         })
      }
   })

export type AddressInput = z.output<typeof addressInputSchema>

/** One rejected field, in the shape both `/api/addresses` routes return. */
export interface AddressFieldIssue {
   field: string
   message: string
}

/**
 * Turn a Zod issue list into the `fields` array the client renders.
 *
 * `path` is always populated for the issues `addressInputSchema` raises, so the
 * `?? ''` only matters if the schema grows a root-level issue later; keeping the
 * fallback here means neither route has to think about it.
 */
export function addressFieldIssues(
   issues: readonly { path: readonly PropertyKey[]; message: string }[]
): AddressFieldIssue[] {
   return issues.map((issue) => ({
      field: String(issue.path[0] ?? ''),
      message: issue.message,
   }))
}
