import prisma from '@/lib/prisma'
import { getStorefrontCategories } from '@/lib/storefront-categories'

const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const MAX_CATEGORY_CHIPS = 8

export interface NotFoundCategory {
   id: string
   title: string
}

export interface NotFoundLatestPost {
   slug: string
   title: string
}

export interface NotFoundExtras {
   categories: NotFoundCategory[]
   latestPost: NotFoundLatestPost | null
}

/**
 * Optional recovery links for the 404 page: top-level categories that
 * actually hold products, and the newest published magazine post.
 *
 * Both reads are best-effort. A 404 must never become a 500 because the
 * catalogue is empty (the production shop currently has no products) or the
 * database hiccuped, so every failure degrades to "no extras" and the page
 * still offers search plus the static quick links.
 */
export async function loadNotFoundExtras(): Promise<NotFoundExtras> {
   const [categories, latestPost] = await Promise.all([
      getStorefrontCategories()
         .then((rows) =>
            rows
               .filter((category) => category.parentId === null)
               .slice(0, MAX_CATEGORY_CHIPS)
               .map(({ id, title }) => ({ id, title }))
         )
         .catch((): NotFoundCategory[] => []),
      prisma.blog
         .findFirst({
            where: {
               isPublished: true,
               OR: [
                  { publishedAt: null },
                  { publishedAt: { lte: new Date() } },
               ],
            },
            select: { slug: true, title: true },
            orderBy: [{ createdAt: SORT_DESCENDING }, { slug: SORT_ASCENDING }],
         })
         .catch((): NotFoundLatestPost | null => null),
   ])

   return { categories, latestPost }
}
