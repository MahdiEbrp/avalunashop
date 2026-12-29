import type { Prisma } from '@/generated/prisma/client'
import {
   parseInt32Filter,
   parseInt32Id,
   parsePageParam,
} from '@/lib/admin/list-query'
import { textSearchOr } from '@/lib/admin/search'
import { parseTehranIsoDay } from '@/lib/tehran-time'

const PERCENT_SCALE = 100
const HIGHEST_PAYABLE = 'highest_payable' as const
const LOWEST_PAYABLE = 'lowest_payable' as const
const NEWEST = 'newest' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const

/**
 * Shared query contract for the admin payments list — used by the RSC page
 * (`/admin/payments`).
 *
 * Supported params (all optional):
 *   q           user name, contains, case-insensitive
 *   number      exact payment number — Persian (۱۲۳) / Arabic-Indic (١٢٣) digits accepted
 *   status      'Processing' | 'Paid' | 'Failed' | 'Denied'
 *   minAmount   payable ≥ value (plain Int32 integer; anything else is ignored)
 *   maxAmount   payable ≤ value (plain Int32 integer; anything else is ignored)
 *   from        createdAt ≥ start of day, YYYY-MM-DD
 *   to          createdAt ≤ end of day, YYYY-MM-DD
 *   sort        'newest' (default) | 'highest_payable' | 'lowest_payable'
 *   page        1-based page number (non-numeric / <1 → 1)
 */

export const PAYMENTS_PAGE_SIZE = 12

export interface PaymentsSearchParams {
   q?: string
   number?: string
   status?: string
   minAmount?: string
   maxAmount?: string
   from?: string
   to?: string
   sort?: string
   page?: string
}

export type PaymentStatusFilter = 'Processing' | 'Paid' | 'Failed' | 'Denied'

export interface PaymentsQuery {
   q?: string
   number?: number
   status?: PaymentStatusFilter
   minAmount?: number
   maxAmount?: number
   from?: Date
   to?: Date
   sort: 'newest' | 'highest_payable' | 'lowest_payable'
   page: number
}

const STATUSES = new Set<PaymentStatusFilter>([
   'Processing',
   'Paid',
   'Failed',
   'Denied',
])

function trim(value: string | undefined): string | undefined {
   const trimmed = value?.trim()

   return trimmed ? trimmed.slice(0, PERCENT_SCALE) : undefined
}

/* `payable` is an Int column: a decimal or out-of-Int32 bound reaching
   Prisma is a validation 500, so only plain Int32 integers survive and
   anything else is simply not an active filter. */
function payableBound(value: string | undefined): number | undefined {
   return parseInt32Filter(value)
}

/** Payment numbers are Int — only non-negative base-10 integers survive. */
function paymentNumber(value: string | undefined): number | undefined {
   return parseInt32Id(value)
}

/* Calendar-day bounds are Tehran days; the shared parser rejects rollover
   dates (2026-02-31) and accepts Persian/Arabic digits. */
function isoDate(
   value: string | undefined,
   endOfDay: boolean
): Date | undefined {
   const day = parseTehranIsoDay(value)
   if (!day) return undefined

   return endOfDay ? new Date(day.endExclusive.getTime() - 1) : day.start
}

function statusFilter(
   value: string | undefined
): PaymentStatusFilter | undefined {
   if (value && STATUSES.has(value as PaymentStatusFilter)) {
      return value as PaymentStatusFilter
   }

   return undefined
}

export function parsePaymentsQuery(
   params: PaymentsSearchParams
): PaymentsQuery {
   const sort =
      params.sort === HIGHEST_PAYABLE || params.sort === LOWEST_PAYABLE
         ? params.sort
         : NEWEST
   const requestedPage = parsePageParam(params.page)
   const fromInput = isoDate(params.from, false)
   const toInput = isoDate(params.to, true)
   /* A reversed range (from after to) is swapped instead of matching nothing. */
   const swapped = Boolean(
      fromInput && toInput && fromInput.getTime() > toInput.getTime()
   )
   const from = swapped ? isoDate(params.to, false) : fromInput
   const to = swapped ? isoDate(params.from, true) : toInput

   return {
      q: trim(params.q),
      number: paymentNumber(params.number),
      status: statusFilter(params.status),
      minAmount: payableBound(params.minAmount),
      maxAmount: payableBound(params.maxAmount),
      from,
      to,
      sort,
      page: requestedPage,
   }
}

export function getPaymentBy(
   sort: PaymentsQuery['sort']
): Prisma.PaymentOrderByWithRelationInput[] {
   /* `id` last: equal payables/timestamps must not repeat across pages. */
   if (sort === HIGHEST_PAYABLE)
      return [{ payable: SORT_DESCENDING }, { id: SORT_ASCENDING }]
   if (sort === LOWEST_PAYABLE)
      return [{ payable: SORT_ASCENDING }, { id: SORT_ASCENDING }]

   return [{ createdAt: SORT_DESCENDING }, { id: SORT_ASCENDING }]
}

function buildPayableFilter(
   query: PaymentsQuery
): Prisma.IntFilter | undefined {
   const hasMin = query.minAmount !== undefined
   const hasMax = query.maxAmount !== undefined
   if (!hasMin && !hasMax) return undefined

   return {
      ...(hasMin ? { gte: query.minAmount } : {}),
      ...(hasMax ? { lte: query.maxAmount } : {}),
   }
}

export function buildPaymentWhere(
   query: PaymentsQuery
): Prisma.PaymentWhereInput {
   const where: Prisma.PaymentWhereInput = {}
   if (query.q) {
      where.user = { OR: textSearchOr(['name', 'phone'], query.q) }
   }
   if (query.number !== undefined) where.number = query.number
   if (query.status) where.status = query.status
   const payable = buildPayableFilter(query)
   if (payable) where.payable = payable

   if (query.from || query.to) {
      where.createdAt = {
         ...(query.from ? { gte: query.from } : {}),
         ...(query.to ? { lte: query.to } : {}),
      }
   }

   return where
}

export const hasActivePaymentFilters = (query: PaymentsQuery): boolean =>
   Boolean(
      query.q ||
      query.number !== undefined ||
      query.status ||
      query.minAmount !== undefined ||
      query.maxAmount !== undefined ||
      query.from ||
      query.to
   )

/** Raw-params page URL helper shared by the page footer links. */
export function buildPaymentsPageUrl(
   params: PaymentsSearchParams,
   page: number
) {
   const query = new URLSearchParams()
   for (const [key, value] of Object.entries({
      ...params,
      page: String(page),
   })) {
      if (value) query.set(key, value)
   }

   const formatAdminPaymentsQueryToString = () => {
      const formatted = `/admin/payments?${query.toString()}` as const
      return formatted
   }
   return formatAdminPaymentsQueryToString()
}
