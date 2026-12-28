import type { Prisma } from '@/generated/prisma/client'
import {
   parseInt32Filter,
   parseInt32Id,
   parsePageParam,
} from '@/lib/admin/list-query'
import { parseTehranIsoDay } from '@/lib/tehran-time'

const PERCENT_SCALE = 100
const TRUE = 'true' as const
const FALSE = 'false' as const
const HIGHEST_PAYABLE = 'highest_payable' as const
const LOWEST_PAYABLE = 'lowest_payable' as const
const NEWEST = 'newest' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const INSENSITIVE = 'insensitive' as const

/**
 * Shared query contract for the admin orders list — used by the RSC page
 * (`/admin/orders`) and the JSON API (`/api/admin/orders`) so both honour the
 * same URL params and produce the same Prisma `where`/`orderBy`.
 *
 * Supported params (all optional):
 *   userId      exact id (deep links from the users admin)
 *   q           user name, contains, case-insensitive
 *   number      exact order number — Persian (۱۲۳) / Arabic-Indic (١٢٣) digits accepted
 *   isPaid      'true' | 'false'
 *   brand       product brand title, contains, case-insensitive (deep link)
 *   category    product category title, contains, case-insensitive (deep link)
 *   minPayable  payable ≥ value (plain Int32 integer; anything else is ignored)
 *   maxPayable  payable ≤ value (plain Int32 integer; anything else is ignored)
 *   from        createdAt ≥ start of day, YYYY-MM-DD
 *   to          createdAt ≤ end of day, YYYY-MM-DD
 *   sort        'newest' (default) | 'highest_payable' | 'lowest_payable'
 *   page        1-based page number (non-numeric / <1 → 1)
 */

export const ORDERS_PAGE_SIZE = 12

export interface OrdersSearchParams {
   userId?: string
   sort?: string
   isPaid?: string
   brand?: string
   category?: string
   page?: string
   minPayable?: string
   maxPayable?: string
   q?: string
   number?: string
   from?: string
   to?: string
}

export interface OrdersQuery {
   userId?: string
   q?: string
   number?: number
   isPaid?: boolean
   brand?: string
   category?: string
   minPayable?: number
   maxPayable?: number
   from?: Date
   to?: Date
   sort: 'newest' | 'highest_payable' | 'lowest_payable'
   page: number
}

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

/** Order numbers are Int — only non-negative base-10 integers survive. */
function orderNumber(value: string | undefined): number | undefined {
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

function paidFlag(value: string | undefined): boolean | undefined {
   if (value === TRUE) return true
   if (value === FALSE) return false

   return undefined
}

export function parseOrdersQuery(params: OrdersSearchParams): OrdersQuery {
   const isPaid = paidFlag(params.isPaid)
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
      userId: trim(params.userId),
      q: trim(params.q),
      number: orderNumber(params.number),
      isPaid,
      brand: trim(params.brand),
      category: trim(params.category),
      minPayable: payableBound(params.minPayable),
      maxPayable: payableBound(params.maxPayable),
      from,
      to,
      sort,
      page: requestedPage,
   }
}

export function getOrderBy(
   sort: OrdersQuery['sort']
): Prisma.OrderOrderByWithRelationInput[] {
   /* `id` last: equal payables/timestamps must not repeat across pages. */
   if (sort === HIGHEST_PAYABLE)
      return [{ payable: SORT_DESCENDING }, { id: SORT_ASCENDING }]
   if (sort === LOWEST_PAYABLE)
      return [{ payable: SORT_ASCENDING }, { id: SORT_ASCENDING }]

   return [{ createdAt: SORT_DESCENDING }, { id: SORT_ASCENDING }]
}

function buildPayableFilter(query: OrdersQuery): Prisma.IntFilter | undefined {
   const hasMin = query.minPayable !== undefined
   const hasMax = query.maxPayable !== undefined
   if (!hasMin && !hasMax) return undefined

   return {
      ...(hasMin ? { gte: query.minPayable } : {}),
      ...(hasMax ? { lte: query.maxPayable } : {}),
   }
}

export function buildOrderWhere(query: OrdersQuery): Prisma.OrderWhereInput {
   const where: Prisma.OrderWhereInput = {}
   if (query.userId) where.userId = query.userId
   if (query.q) {
      where.user = { name: { contains: query.q, mode: INSENSITIVE } }
   }
   if (query.number !== undefined) where.number = query.number
   if (query.isPaid !== undefined) where.isPaid = query.isPaid
   const payable = buildPayableFilter(query)
   if (payable) where.payable = payable

   if (query.from || query.to) {
      where.createdAt = {
         ...(query.from ? { gte: query.from } : {}),
         ...(query.to ? { lte: query.to } : {}),
      }
   }

   if (query.brand || query.category) {
      where.orderItems = {
         some: {
            product: {
               ...(query.brand
                  ? {
                       brand: {
                          title: {
                             contains: query.brand,
                             mode: INSENSITIVE,
                          },
                       },
                    }
                  : {}),
               ...(query.category
                  ? {
                       categories: {
                          some: {
                             title: {
                                contains: query.category,
                                mode: INSENSITIVE,
                             },
                          },
                       },
                    }
                  : {}),
            },
         },
      }
   }

   return where
}

export const hasActiveOrderFilters = (query: OrdersQuery): boolean =>
   Boolean(
      query.userId ||
      query.q ||
      query.number !== undefined ||
      query.isPaid !== undefined ||
      query.brand ||
      query.category ||
      query.minPayable !== undefined ||
      query.maxPayable !== undefined ||
      query.from ||
      query.to
   )

/** Raw-params page URL helper shared by the page footer links. */
export function buildOrdersPageUrl(params: OrdersSearchParams, page: number) {
   const query = new URLSearchParams()
   for (const [key, value] of Object.entries({
      ...params,
      page: String(page),
   })) {
      if (value) query.set(key, value)
   }

   const formatAdminOrdersQueryToString = () => {
      const formatted = `/admin/orders?${query.toString()}` as const
      return formatted
   }
   return formatAdminOrdersQueryToString()
}
