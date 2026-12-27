import { resolveLocation } from '@/lib/geography'
import { roundToman } from '@/lib/money'
import type {
   CarrierCode as ShippingCarrierCodeName,
   ShippingCarrierProvider,
} from '@/lib/providers/shipping-carrier'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const CARRIER_CALCULATED = 'CarrierCalculated' as const
const FLAT_RATE = 'FlatRate' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const CITY_NOT_SUPPORTED_2 = 'CITY_NOT_SUPPORTED' as const
const CARRIER_QUOTE_UNAVAILABLE_2 = 'CARRIER_QUOTE_UNAVAILABLE' as const
const FREE = 'Free' as const
const FREE_ABOVE = 'FreeAbove' as const
const PERCENT_SCALE = 100
const FAKE = 'fake' as const
const CARRIER_CITY_CODE_MISSING_2 = 'CARRIER_CITY_CODE_MISSING' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_shipping' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export type ShippingMethodType =
   'FlatRate' | 'Free' | 'FreeAbove' | 'CarrierCalculated' | 'Postpaid'

/** Synthetic checkout option used only while no active method is defined. */
export const DEFAULT_POSTPAID_SHIPPING_ID = 'default-postpaid'
export const DEFAULT_POSTPAID_SHIPPING_TITLE = 'پس‌کرایه'
export const DEFAULT_POSTPAID_SHIPPING_DESCRIPTION =
   'هزینه ارسال هنگام تحویل پرداخت می‌شود.'

export function defaultPostpaidShippingMethod() {
   return {
      id: DEFAULT_POSTPAID_SHIPPING_ID,
      code: DEFAULT_POSTPAID_SHIPPING_ID,
      title: DEFAULT_POSTPAID_SHIPPING_TITLE,
      description: DEFAULT_POSTPAID_SHIPPING_DESCRIPTION,
      type: 'Postpaid' as const,
      amount: 0,
      freeAbove: null,
      allowedCities: [] as string[],
      carrier: null,
      carrierRateAvailable: false,
      available: true,
      unavailableReason: null,
   }
}

/* Live carrier pricing is not wired to any provider yet: such methods are
   read-only in the admin screen, so the edit form only ever accepts the
   hand-priced types. Mapping keeps the select's value valid either way. */
export type EditableShippingMethodType = Exclude<
   ShippingMethodType,
   'CarrierCalculated' | 'Postpaid'
>

export function editableMethodType(
   type: ShippingMethodType
): EditableShippingMethodType {
   return type === CARRIER_CALCULATED || type === 'Postpaid' ? FLAT_RATE : type
}

export interface ShippingMethodQuoteInput {
   type: ShippingMethodType
   amount: number
   freeAbove: number | null
   allowedProvinceIds?: string[]
   allowedCityIds?: string[]
   carrierCityCode?: string | null
   cityId?: string
   provinceId?: string
   allowedCities: string[]
}

export interface ShippingQuote {
   available: boolean
   amount: number
   reason?:
      | 'CITY_NOT_SUPPORTED'
      | 'CARRIER_QUOTE_UNAVAILABLE'
      | 'CARRIER_CITY_CODE_MISSING'
}

/* Arabic and Persian share letters that render alike but differ by code point,
   and both keyboards reach real users. Folding them (plus ZWNJ and tatweel)
   keeps "كرج" and "کرج" the same city. */
const LETTER_FOLDS: readonly (readonly [RegExp, string])[] = [
   [/[يیۍ]/g, runtimeT('messageLine50')],
   [/[كک]/g, runtimeT('messageLine51')],
   [/[أإآٱ]/g, runtimeT('messageLine52')],
   [/[ةۀ]/g, runtimeT('messageLine53')],
   [/ؤ/g, runtimeT('messageLine54')],
   [/\u0640/g, ''],
   [/\u200C/g, ''],
]

/* U+06F0 (۰) and U+0660 (٠) start the two digit ranges. */
const PERSIAN_DIGIT_ZERO = 1776
const ARABIC_DIGIT_ZERO = 1632

/* Persian ۰-۹ and Arabic-Indic ٠-٩ digits mean the same numbers. */
function toAsciiDigits(value: string) {
   return value.replaceAll(/[\u06F0-\u06F9\u0660-\u0669]/g, (digit) => {
      /* Both ranges are single BMP code units, so the code point is the digit's
         code. A regex match cannot be empty, but `codePointAt` is typed
         `number | undefined`; returning the original digit keeps the function
         total instead of producing `NaN` from `undefined - 1776`. */
      const code = digit.codePointAt(0)
      /* v8 ignore next -- unreachable: a regex match is never an empty string */
      if (code === undefined) return digit

      return String(
         code -
            (code >= PERSIAN_DIGIT_ZERO
               ? PERSIAN_DIGIT_ZERO
               : ARABIC_DIGIT_ZERO)
      )
   })
}

export function normalizeCity(city?: string | null) {
   let value = toAsciiDigits((city ?? '').trim().replaceAll(/\s+/g, ' '))

   for (const [pattern, replacement] of LETTER_FOLDS)
      value = value.replaceAll(pattern, replacement)

   return value.toLocaleLowerCase(PERSIAN_REGION_LOCALE)
}

/**
 * Split an administrator-entered city list. The field is free text, so every
 * separator an Iranian keyboard produces has to work: ASCII comma, Persian
 * comma, semicolon and newlines.
 */
export function parseAllowedCities(value: string) {
   return [
      ...new Set(
         value
            .split(/[,،;\n\r]+/)
            .map((city) => city.trim())
            .filter(Boolean)
      ),
   ]
}

/**
 * Whether the admin may offer live carrier pricing.
 *
 * A `CarrierCalculated` method is only usable when the carrier row it points at
 * is active and configured. A `Fake` carrier satisfies that by construction —
 * it prices locally from its own `settings` — which is what finally makes the
 * `CarrierCalculated` branch reachable in a development shop. A `Live` carrier
 * still has no rates integration, so it keeps refusing; see
 * `src/lib/providers/shipping-carrier.ts`.
 *
 * The check is shared by the admin API and the storefront quote so the two
 * cannot disagree.
 */
export function canOfferCarrierRate(input: {
   carrierIsActive: boolean
   carrierConfigured: boolean
}): boolean {
   /* A carrier row is offered only when it is both active and configured:
      either half missing would quote a rate the shop cannot honour. */
   return input.carrierIsActive && input.carrierConfigured
}

export function quoteShipping(
   method: ShippingMethodQuoteInput,
   city: string,
   discountedSubtotal: number
): ShippingQuote {
   const location = resolveLocation({
      city,
      cityId: method.cityId,
      provinceId: method.provinceId,
   })
   if (
      !location ||
      ((method.allowedProvinceIds?.length ?? 0) > 0 &&
         !method.allowedProvinceIds?.includes(location.provinceId)) ||
      ((method.allowedCityIds?.length ?? 0) > 0 &&
         !method.allowedCityIds?.includes(location.cityId))
   ) {
      return { available: false, amount: 0, reason: CITY_NOT_SUPPORTED_2 }
   }
   if (
      method.allowedCities.length > 0 &&
      !method.allowedCities.some(
         (allowed) => normalizeCity(allowed) === normalizeCity(city)
      )
   ) {
      return { available: false, amount: 0, reason: CITY_NOT_SUPPORTED_2 }
   }

   if (method.type === CARRIER_CALCULATED) {
      /* The synchronous quote cannot await a carrier. Callers that can await
         use `quoteShippingWithCarrier`; this branch stays for the ones that
         cannot, and it refuses rather than guessing a price. */
      return {
         available: false,
         amount: 0,
         reason: CARRIER_QUOTE_UNAVAILABLE_2,
      }
   }

   if (method.type === FREE || method.type === 'Postpaid')
      return { available: true, amount: 0 }

   if (
      method.type === FREE_ABOVE &&
      discountedSubtotal >= (method.freeAbove ?? Infinity)
   ) {
      return { available: true, amount: 0 }
   }

   /* `amount` is stored as integer Toman; anything else in the column is
      legacy data or a bad write, and charging it would be a billing bug. */
   return { available: true, amount: roundToman(method.amount) }
}

export function calculateDiscountedSubtotal(
   items: { count: number; product: { price: number; discount: number } }[],
   coupon: { percent: number; maxDiscountAmount: number } | null
) {
   const total = items.reduce(
      (sum, item) => sum + item.count * item.product.price,
      0
   )
   const rawProductDiscount = items.reduce(
      (sum, item) => sum + item.count * item.product.discount,
      0
   )
   const productDiscount = Math.min(total, Math.max(0, rawProductDiscount))
   const afterProductDiscount = Math.max(0, total - productDiscount)
   const percent = coupon
      ? Math.min(PERCENT_SCALE, Math.max(0, coupon.percent))
      : 0
   const couponDiscount = coupon
      ? Math.min(
           afterProductDiscount,
           roundToman(afterProductDiscount * (percent / PERCENT_SCALE)),
           roundToman(coupon.maxDiscountAmount)
        )
      : 0

   /* Every returned figure is whole Toman: the order rows store `Int`, and a
      fraction here would either fail the insert or round silently. */
   return {
      total: roundToman(total),
      discount: roundToman(productDiscount + couponDiscount),
      subtotalAfterDiscount: roundToman(
         Math.max(0, afterProductDiscount - couponDiscount)
      ),
   }
}

export function calculateOrderTotals(
   items: { count: number; product: { price: number; discount: number } }[],
   coupon: { percent: number; maxDiscountAmount: number } | null,
   tax: { enabled: boolean; rate: number },
   shipping: number
) {
   const {
      total,
      discount,
      subtotalAfterDiscount: taxable,
   } = calculateDiscountedSubtotal(items, coupon)
   const taxRate = tax.enabled ? Math.min(1, Math.max(0, tax.rate)) : 0
   const taxAmount = roundToman(taxable * taxRate)
   const safeShipping = roundToman(shipping)
   /* Payable is the sum of the rounded parts, so the stored line items always
      add up to the stored total exactly. */
   const payable = taxable + taxAmount + safeShipping

   return {
      total,
      discount,
      tax: taxAmount,
      shipping: safeShipping,
      payable: roundToman(payable),
      taxRateSnapshot: taxRate,
   }
}

/**
 * A shipping quote that can price a carrier method.
 *
 * `quoteShipping` is synchronous because every hand-priced type is arithmetic.
 * A carrier quote is not: it may call an API. Rather than make every caller
 * await a promise that is already resolved, this function handles the one type
 * that needs it and delegates everything else unchanged — so the flat-rate,
 * free and free-above behaviour is literally the tested function, not a copy
 * that can drift from it.
 */
export async function quoteShippingWithCarrier(
   method: ShippingMethodQuoteInput & {
      carrier?: {
         code: ShippingCarrierCodeName
         provider: ShippingCarrierProvider
      } | null
      weightGrams?: number
   },
   city: string,
   discountedSubtotal: number
): Promise<ShippingQuote> {
   /* A carrier method is priced *only* by its adapter, so the synchronous
      `quoteShipping` must not be consulted for availability — it refuses that
      type by design, and checking it first made this whole function a no-op that
      returned `CARRIER_QUOTE_UNAVAILABLE` on every call. City and subtotal rules
      still apply, so they are evaluated here rather than through
      `quoteShipping`. */
   if (method.type !== CARRIER_CALCULATED) {
      return quoteShipping(method, city, discountedSubtotal)
   }

   const location = resolveLocation({
      city,
      cityId: method.cityId,
      provinceId: method.provinceId,
   })
   if (
      !location ||
      ((method.allowedProvinceIds?.length ?? 0) > 0 &&
         !method.allowedProvinceIds?.includes(location.provinceId)) ||
      ((method.allowedCityIds?.length ?? 0) > 0 &&
         !method.allowedCityIds?.includes(location.cityId))
   ) {
      return { available: false, amount: 0, reason: CITY_NOT_SUPPORTED_2 }
   }
   if (
      method.allowedCities.length > 0 &&
      !method.allowedCities.some(
         (allowed) => normalizeCity(allowed) === normalizeCity(city)
      )
   ) {
      return { available: false, amount: 0, reason: CITY_NOT_SUPPORTED_2 }
   }

   /* A carrier method with no carrier is a row nothing can price. Refusing is
      the only honest answer; quoting zero would ship for free. */
   if (!method.carrier) {
      return {
         available: false,
         amount: 0,
         reason: CARRIER_QUOTE_UNAVAILABLE_2,
      }
   }

   // Fake carriers are local test services; real carrier codes must be sourced.
   const code = method.carrierCityCode
   if (method.carrier.provider.name !== FAKE && !code)
      return {
         available: false,
         amount: 0,
         reason: CARRIER_CITY_CODE_MISSING_2,
      }
   try {
      const quote = await method.carrier.provider.quote({
         cityCode: code ?? undefined,
         city,
         weightGrams: method.weightGrams ?? 0,
         subtotal: discountedSubtotal,
      })

      return { available: true, amount: roundToman(quote.amount) }
   } catch {
      return {
         available: false,
         amount: 0,
         reason: CARRIER_QUOTE_UNAVAILABLE_2,
      }
   }
}
