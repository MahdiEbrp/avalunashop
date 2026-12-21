import type { Prisma } from '@/generated/prisma/client'
import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import { unstable_cache } from 'next/cache'

const SORT_ASCENDING = 'asc' as const
const LENGTH_THRESHOLD_500 = 500
const CONTRACT_BRANDID = 'brandId' as const
const CONTRACT_DISCOVERY_CATEGORY_COUNTS_V1 =
   'discovery-category-counts-v1' as const
const CONTRACT_DISCOVERY_BRAND_COUNTS_V1 = 'discovery-brand-counts-v1' as const

/** Counts exclude their own filter but include all other validated predicates.
 * Category membership is streamed in bounded pages, not an unbounded client
 * payload or a per-category query loop. Each product counts once per ancestor. */
async function categoryCounts(
   where: Prisma.ProductWhereInput,
   categories: { id: string; parentId: string | null }[]
) {
   const parents = new Map(categories.map((row) => [row.id, row.parentId]))
   const counts: Record<string, number> = Object.fromEntries(
      categories.map((row) => [row.id, 0])
   )
   let cursor: string | undefined
   while (true) {
      const rows = await prisma.product.findMany({
         where,
         select: { id: true, categories: { select: { id: true } } },
         orderBy: { id: SORT_ASCENDING },
         take: 500,
         ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      })
      for (const row of rows) {
         const seen = new Set<string>()
         for (const category of row.categories ?? []) {
            let id: string | null | undefined = category.id
            while (id && parents.has(id) && !seen.has(id)) {
               seen.add(id)
               counts[id] += 1
               id = parents.get(id)
            }
         }
      }
      if (rows.length < LENGTH_THRESHOLD_500) break
      cursor = rows.at(-1)?.id
   }
   return counts
}

async function brandCounts(where: Prisma.ProductWhereInput) {
   const rows = await prisma.product.groupBy({
      by: [CONTRACT_BRANDID],
      where,
      _count: { _all: true },
   })
   return Object.fromEntries(
      rows.map((row) => [row.brandId, row._count._all])
   ) as Record<string, number>
}

export const getDiscoveryCategoryCounts = unstable_cache(
   categoryCounts,
   [CONTRACT_DISCOVERY_CATEGORY_COUNTS_V1],
   { revalidate: 30, tags: [CATALOG_TAG] }
)
export const getDiscoveryBrandCounts = unstable_cache(
   brandCounts,
   [CONTRACT_DISCOVERY_BRAND_COUNTS_V1],
   { revalidate: 30, tags: [CATALOG_TAG] }
)
