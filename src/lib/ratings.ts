import prisma from '@/lib/prisma'
import type { RatingSummary } from '@/types/product'

const MAX_STAR_RATING = 5
const ROUNDING_SCALE_10 = 10
const CONTRACT_PRODUCTID = 'productId' as const
const CONTRACT_RATING = 'rating' as const

/**
 * Rating aggregation from `ProductReview`.
 *
 * `summarizeRatings` is pure so the distribution math is unit-testable without
 * a database; `getRatingSummaries` is the batched server-side query used by
 * the listing, home page and PDP.
 */

export interface RawRatingCount {
   rating: number
   count: number
}

export const EMPTY_DISTRIBUTION: [number, number, number, number, number] = [
   0, 0, 0, 0, 0,
]

export function emptyRatingSummary(): RatingSummary {
   return { average: 0, count: 0, distribution: [...EMPTY_DISTRIBUTION] }
}

/** Fold raw `{rating, count}` rows into a display-ready summary. */
export function summarizeRatings(rows: RawRatingCount[]): RatingSummary {
   const distribution: [number, number, number, number, number] = [
      ...EMPTY_DISTRIBUTION,
   ]
   let total = 0
   let weighted = 0

   for (const row of rows) {
      const star = Math.trunc(row.rating)
      const count = Number.isFinite(row.count)
         ? Math.max(0, Math.trunc(row.count))
         : 0
      if (star < 1 || star > MAX_STAR_RATING || count === 0) continue
      distribution[star - 1] += count
      total += count
      weighted += star * count
   }

   if (total === 0) return emptyRatingSummary()

   return {
      average:
         Math.round((weighted / total) * ROUNDING_SCALE_10) / ROUNDING_SCALE_10,
      count: total,
      distribution,
   }
}

/**
 * Batched `groupBy` for the products currently on screen — one query, no N+1.
 * Products without reviews are absent from the map (callers decide the fallback).
 */
export async function getRatingSummaries(
   productIds: string[]
): Promise<Map<string, RatingSummary>> {
   const ids = [...new Set(productIds.filter(Boolean))]
   if (ids.length === 0) return new Map()

   const grouped = await prisma.productReview.groupBy({
      by: [CONTRACT_PRODUCTID, CONTRACT_RATING],
      where: { productId: { in: ids } },
      _count: { _all: true },
   })

   const perProduct = new Map<string, RawRatingCount[]>()
   for (const row of grouped) {
      const bucket = perProduct.get(row.productId) ?? []
      bucket.push({ rating: row.rating, count: row._count._all })
      perProduct.set(row.productId, bucket)
   }

   const summaries = new Map<string, RatingSummary>()
   for (const [productId, rows] of perProduct) {
      summaries.set(productId, summarizeRatings(rows))
   }

   return summaries
}
