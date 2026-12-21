import prisma from '@/lib/prisma'
import { unstable_cache } from 'next/cache'

const PUBLISHED_STATUS = 'PUBLISHED' as const
const SORT_DESCENDING = 'desc' as const
const CONTRACT_PRODUCTS_JSON = 'products-json' as const

/**
 * The product payload behind `/api/products`, cached through `next/cache`
 * for a short window and tagged, so an admin write can invalidate it
 * immediately instead of waiting the window out (`revalidateTag(CATALOG_TAG)`
 * in the admin routes).
 */
export const CATALOG_TAG = 'catalog'

/**
 * The `/api/products` body, serialised once per window.
 *
 * Cached as a string rather than an object so the route can hand it straight to
 * the response without re-serialising it on every request — under the load test
 * this route is the single hottest endpoint.
 */
export const getProductsJson = unstable_cache(
   async (): Promise<string> => {
      const products = await prisma.product.findMany({
         where: { status: PUBLISHED_STATUS },
         include: { brand: true, categories: true },
         orderBy: { createdAt: SORT_DESCENDING },
      })

      return JSON.stringify(products)
   },
   [CONTRACT_PRODUCTS_JSON],
   { revalidate: 30, tags: [CATALOG_TAG] }
)
