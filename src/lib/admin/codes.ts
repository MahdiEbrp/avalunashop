import type { Prisma } from '@/generated/prisma/client'
import { parsePageParam } from '@/lib/admin/list-query'

const PERCENT_SCALE = 100
const NEWEST = 'newest' as const
const UPCOMING = 'upcoming' as const
const EXPIRED = 'expired' as const
const EXHAUSTED = 'exhausted' as const
const ACTIVE = 'active' as const
const INSENSITIVE = 'insensitive' as const
const PERCENT_DESC = 'percent_desc' as const
const SORT_DESCENDING = 'desc' as const
const PERCENT_ASC = 'percent_asc' as const
const SORT_ASCENDING = 'asc' as const

/**
 * Shared query contract for the admin discount codes list — used by the RSC
 * page (`/admin/codes`).
 *
 * Supported params (all optional):
 *   q       code or description contains, case-insensitive
 *   status  'active' | 'upcoming' | 'expired' | 'exhausted' — mutually
 *           exclusive, derived from the Tehran wall clock plus stock
 *   sort    'newest' (createdAt desc — default) | 'percent_desc' | 'percent_asc'
 *   page    1-based page number (non-numeric / <1 → 1)
 *
 * Status semantics (all relative to `now`):
 *   upcoming   startDate > now — not redeemable yet
 *   expired    endDate < now — no longer redeemable
 *   exhausted  inside the validity window but stock ≤ 0
 *   active     inside the validity window and stock > 0
 */

export const CODES_PAGE_SIZE = 12

export interface CodesSearchParams {
   q?: string
   status?: string
   sort?: string
   page?: string
}

export type CodeSort = 'newest' | 'percent_desc' | 'percent_asc'
export type CodeStatus = 'active' | 'upcoming' | 'expired' | 'exhausted'

export interface CodesQuery {
   q?: string
   status?: CodeStatus
   sort: CodeSort
   page: number
}

const STATUSES = new Set<CodeStatus>([
   'active',
   'upcoming',
   'expired',
   'exhausted',
])
const SORTS = new Set<CodeSort>(['newest', 'percent_desc', 'percent_asc'])

function trim(value: string | undefined): string | undefined {
   const trimmed = value?.trim()

   return trimmed ? trimmed.slice(0, PERCENT_SCALE) : undefined
}

function statusFilter(value: string | undefined): CodeStatus | undefined {
   return value && STATUSES.has(value as CodeStatus)
      ? (value as CodeStatus)
      : undefined
}

export function parseCodesQuery(params: CodesSearchParams): CodesQuery {
   const sort =
      params.sort && SORTS.has(params.sort as CodeSort)
         ? (params.sort as CodeSort)
         : NEWEST

   const requestedPage = parsePageParam(params.page)

   return {
      q: trim(params.q),
      status: statusFilter(params.status),
      sort,
      page: requestedPage,
   }
}

/** Counts non-default filter state — «newest» sort is free of charge. */
export const hasActiveCodesFilters = (query: CodesQuery): boolean =>
   Boolean(query.q || query.status || query.sort !== NEWEST)

export function getCodeStatus(
   code: Readonly<{ startDate: Date; endDate: Date; stock: number }>,
   now: Date
): CodeStatus {
   if (code.startDate > now) return UPCOMING
   if (code.endDate < now) return EXPIRED
   if (code.stock <= 0) return EXHAUSTED

   return ACTIVE
}

/** Prisma status clauses — mirrors {@link getCodeStatus} exactly. */
function statusWhere(
   status: CodeStatus,
   now: Date
): Prisma.DiscountCodeWhereInput {
   switch (status) {
      case ACTIVE: {
         return {
            startDate: { lte: now },
            endDate: { gte: now },
            stock: { gt: 0 },
         }
      }
      case EXHAUSTED: {
         return {
            startDate: { lte: now },
            endDate: { gte: now },
            stock: { lte: 0 },
         }
      }
      case UPCOMING: {
         return { startDate: { gt: now } }
      }
      case EXPIRED: {
         return { endDate: { lt: now } }
      }
   }
}

export function buildCodeWhere(
   query: CodesQuery,
   now: Date = new Date()
): Prisma.DiscountCodeWhereInput {
   const where: Prisma.DiscountCodeWhereInput = {}
   if (query.q) {
      where.OR = [
         { code: { contains: query.q, mode: INSENSITIVE } },
         { description: { contains: query.q, mode: INSENSITIVE } },
      ]
   }
   if (query.status) {
      Object.assign(where, statusWhere(query.status, now))
   }

   return where
}

export function getCodeOrderBy(
   sort: CodesQuery['sort']
): Prisma.DiscountCodeOrderByWithRelationInput[] {
   if (sort === PERCENT_DESC)
      return [
         { percent: SORT_DESCENDING },
         { createdAt: SORT_DESCENDING },
         { id: SORT_ASCENDING },
      ]
   if (sort === PERCENT_ASC)
      return [
         { percent: SORT_ASCENDING },
         { createdAt: SORT_DESCENDING },
         { id: SORT_ASCENDING },
      ]

   return [{ createdAt: SORT_DESCENDING }, { id: SORT_ASCENDING }]
}

/** Raw-params page URL helper shared by the page footer links. */
export function buildCodesPageUrl(params: CodesSearchParams, page: number) {
   const query = new URLSearchParams()
   for (const [key, value] of Object.entries({
      ...params,
      page: String(page),
   })) {
      if (value) query.set(key, value)
   }

   const formatAdminCodesQueryToString = () => {
      const formatted = `/admin/codes?${query.toString()}` as const
      return formatted
   }
   return formatAdminCodesQueryToString()
}
