import { Prisma } from '@/generated/prisma/client'
import prisma from '@/lib/prisma'

export interface CategoryPreviewProduct {
   categoryId: string
   id: string
   title: string
}

/** Independently bound each requested leaf's preview. A busy category must not
 * starve another leaf by occupying a global latest-products candidate window.
 * Callers supply visible leaf ids from the active storefront tree, not URL input.
 */
export async function getCategoryPreviewProducts(
   categoryIds: readonly string[]
): Promise<CategoryPreviewProduct[]> {
   const ids = [...new Set(categoryIds)]
   /* Always a promise, even with nothing to preview: the storefront layout
      calls `.catch()` on the result, and a bare `[]` here crashed every
      storefront page on a fresh install with zero categories. */
   if (ids.length === 0) return []
   const categoryPreviewSql = Prisma.sql`
      SELECT leaf.id AS "categoryId", product."id", product."title"
      FROM unnest(${ids}::text[]) AS leaf(id)
      CROSS JOIN LATERAL (
         SELECT p."id", p."title", p."createdAt"
         FROM "Product" p
         JOIN "_CategoryToProduct" cp ON cp."B" = p."id"
         WHERE cp."A" = leaf.id
            AND p."status" = 'PUBLISHED' AND p."isAvailable" = true
         ORDER BY p."createdAt" DESC, p."id" ASC
         LIMIT 4
      ) AS product
      ORDER BY leaf.id, product."createdAt" DESC, product."id" ASC
   `
   return prisma.$queryRaw<CategoryPreviewProduct[]>(categoryPreviewSql)
}
