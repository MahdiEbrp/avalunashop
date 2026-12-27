/**
 * A Toman amount written out in Persian words («مبلغ به حروف») for the
 * sales invoice, where the words are the legally binding reading of the
 * total. Pure and dependency-free so the invoice, its tests and any future
 * receipt share one converter.
 *
 * Supports 0 up to just under 10^18 (هزار تریلیارد) — far past
 * `MAX_TOMAN` in `lib/money.ts` — and refuses anything else instead of
 * printing a wrong amount on a legal document.
 */

const ONES = [
   'صفر',
   'یک',
   'دو',
   'سه',
   'چهار',
   'پنج',
   'شش',
   'هفت',
   'هشت',
   'نه',
   'ده',
   'یازده',
   'دوازده',
   'سیزده',
   'چهارده',
   'پانزده',
   'شانزده',
   'هفده',
   'هجده',
   'نوزده',
] as const

const TENS = [
   '',
   '',
   'بیست',
   'سی',
   'چهل',
   'پنجاه',
   'شصت',
   'هفتاد',
   'هشتاد',
   'نود',
] as const

const HUNDREDS = [
   '',
   'یکصد',
   'دویست',
   'سیصد',
   'چهارصد',
   'پانصد',
   'ششصد',
   'هفتصد',
   'هشتصد',
   'نهصد',
] as const

/** Scale word per three-digit group, least significant first. */
const SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون', 'تریلیارد'] as const

const GROUP_BASE = 1000
const TEN = 10
const TWENTY = 20
const HUNDRED = 100
const CONJUNCTION = ' و '

/** One three-digit group (1–999) in words; 0 contributes nothing. */
function groupWords(group: number): string {
   const parts: string[] = []
   const hundreds = Math.floor(group / HUNDRED)
   const rest = group % HUNDRED
   if (hundreds > 0) parts.push(HUNDREDS[hundreds])
   if (rest >= TWENTY) {
      parts.push(TENS[Math.floor(rest / TEN)])
      if (rest % TEN > 0) parts.push(ONES[rest % TEN])
   } else if (rest > 0) {
      parts.push(ONES[rest])
   }
   return parts.join(CONJUNCTION)
}

/**
 * `1234567` → «یک میلیون و دویست و سی و چهار هزار و پانصد و شصت و هفت».
 *
 * @throws RangeError on a negative, fractional or out-of-range amount —
 * an invoice must fail loudly rather than spell a wrong total.
 */
export function persianAmountWords(amount: number): string {
   if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new RangeError(`INVALID_AMOUNT_WORDS_INPUT: ${amount}`)
   }
   if (amount === 0) return ONES[0]

   const groups: number[] = []
   let remaining = amount
   while (remaining > 0) {
      groups.push(remaining % GROUP_BASE)
      remaining = Math.floor(remaining / GROUP_BASE)
   }
   if (groups.length > SCALES.length) {
      throw new RangeError(`AMOUNT_WORDS_OUT_OF_RANGE: ${amount}`)
   }

   const parts: string[] = []
   for (let index = groups.length - 1; index >= 0; index--) {
      const group = groups[index]
      if (group === 0) continue
      /* «یک هزار» is not how the amount is read; the bare scale word is.
         Every higher scale keeps its «یک» («یک میلیون»). */
      const words =
         group === 1 && index === 1
            ? SCALES[index]
            : [groupWords(group), SCALES[index]].filter(Boolean).join(' ')
      parts.push(words)
   }
   return parts.join(CONJUNCTION)
}

/** The invoice line: words plus the currency unit («… تومان»). */
export function persianAmountWordsToman(amount: number): string {
   return `${persianAmountWords(amount)} تومان`
}
