import { toLatinDigits } from '@/lib/digits'

/**
 * Shared parsing for admin list URLs.
 *
 * Every list page reads the same two shapes out of the query string — a page
 * number and, on the money lists, an amount bound — and every page used to
 * parse them slightly differently. The differences were the bugs: a page past
 * the end rendered an empty table captioned «صفحه ۹۹۹ از ۳», a huge page
 * produced a `skip` Prisma rejects, and `minAmount=2500.5` reached an Int
 * column and 500ed. One parser, one behaviour.
 */

/** Prisma `Int` columns are signed 32-bit; anything outside cannot be queried. */
export const INT32_MIN = -2_147_483_648
export const INT32_MAX = 2_147_483_647

/**
 * A 1-based page number from the URL. Only plain base-10 integers survive —
 * Persian/Arabic digits are normalized first — so `page=1e3`, `page=1.5` and
 * `page=abc` all mean page 1 instead of a surprising skip. A huge but valid
 * page is kept as-is; `clampPage` brings it back into range once the row
 * count is known, which is the only place the real bound exists.
 */
export function parsePageParam(raw?: string): number {
   const normalized = raw ? toLatinDigits(raw.trim()) : ''
   if (!/^\d+$/.test(normalized)) return 1
   const parsed = Number.parseInt(normalized, 10)
   if (!Number.isSafeInteger(parsed) || parsed < 1) return 1

   return parsed
}

/** Pages in a filtered list; an empty list still has exactly one page. */
export function totalPagesFor(total: number, pageSize: number): number {
   if (!Number.isFinite(total) || total <= 0) return 1
   if (!Number.isFinite(pageSize) || pageSize <= 0) return 1

   return Math.max(1, Math.ceil(total / pageSize))
}

/**
 * The page to actually render: the requested one, brought inside
 * `[1, totalPages]`. Callers must count first and query second — computing
 * `skip` from the raw URL page is how `?page=999999999` turned into a Prisma
 * validation error instead of the last page.
 */
export function clampPage(
   requested: number,
   total: number,
   pageSize: number
): number {
   const page =
      Number.isSafeInteger(requested) && requested >= 1 ? requested : 1

   return Math.min(page, totalPagesFor(total, pageSize))
}

/**
 * An amount bound for an Int column (payable, price, stock). Only plain
 * integers inside Int32 survive; decimals, exponents and out-of-range values
 * are ignored — returning `undefined` means the filter is not active, so the
 * UI never claims a filter the query did not apply. Persian/Arabic digits
 * are normalized, matching the order/payment number parsers.
 */
export function parseInt32Filter(raw: string | undefined): number | undefined {
   const normalized = raw ? toLatinDigits(raw.trim()) : ''
   if (!/^-?\d+$/.test(normalized)) return undefined
   const parsed = Number.parseInt(normalized, 10)
   if (!Number.isSafeInteger(parsed)) return undefined
   if (parsed < INT32_MIN || parsed > INT32_MAX) return undefined

   return parsed
}

/**
 * An exact Int identifier from the URL (order/payment/ticket number).
 * Non-negative plain integers inside Int32 only: `1e3` must not find #1000.
 */
export function parseInt32Id(raw?: string): number | undefined {
   const parsed = parseInt32Filter(raw)

   return parsed !== undefined && parsed >= 0 ? parsed : undefined
}
