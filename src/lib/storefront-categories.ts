import { Prisma } from '@/generated/prisma/client'
import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import type { StorefrontCategory } from '@/lib/storefront-category-tree'
import { unstable_cache } from 'next/cache'
import { cache } from 'react'

const STOREFRONT_CATEGORY_TREE_V3 = 'storefront-category-tree-v3' as const

/** Only root-reachable active branches, counting published products once per
 * subtree (even when a product belongs to both an ancestor and a descendant).
 * Aggregation stays in PostgreSQL: no unbounded product-id lists in the client.
 * UNION, rather than UNION ALL, also makes malformed cycles terminate.
 */
function loadStorefrontCategories(): Promise<StorefrontCategory[]> {
   const storefrontCategorySql = Prisma.sql`
      WITH RECURSIVE visible AS (
         SELECT "id", "title", "description", "image", "seoTitle", "seoDescription", "parentId", "sortOrder"
         FROM "Category" WHERE "isActive" = true AND "parentId" IS NULL
         UNION
         SELECT c."id", c."title", c."description", c."image", c."seoTitle", c."seoDescription", c."parentId", c."sortOrder"
         FROM "Category" c JOIN visible v ON c."parentId" = v."id"
         WHERE c."isActive" = true
      ), branches AS (
         SELECT "id" AS root, "id" AS descendant FROM visible
         UNION
         SELECT b.root, c."id" FROM branches b
         JOIN visible c ON c."parentId" = b.descendant
      )
      SELECT v."id", v."title", v."description", v."image", v."seoTitle", v."seoDescription", v."parentId", v."sortOrder",
         COUNT(DISTINCT p."id")::integer AS "productCount"
      FROM visible v
      JOIN branches b ON b.root = v."id"
      LEFT JOIN "_CategoryToProduct" cp ON cp."A" = b.descendant
      LEFT JOIN "Product" p ON p."id" = cp."B" AND p."status" = 'PUBLISHED'
      GROUP BY v."id", v."title", v."description", v."image", v."seoTitle", v."seoDescription", v."parentId", v."sortOrder"
      HAVING COUNT(DISTINCT p."id") > 0
      ORDER BY v."sortOrder", v."title", v."id"
   `
   return prisma.$queryRaw<StorefrontCategory[]>(storefrontCategorySql)
}

// Share a short-lived result across requests and deduplicate layout/listing reads.
// Every existing catalog/category write invalidates CATALOG_TAG immediately.
export const getStorefrontCategories = cache(
   unstable_cache(loadStorefrontCategories, [STOREFRONT_CATEGORY_TREE_V3], {
      revalidate: 60,
      tags: [CATALOG_TAG],
   })
)
