import {
   CATEGORIES_PAGE_SIZE,
   type CategoriesSearchParams,
   buildCategoriesPageUrl,
   countCategoryNodes,
   filterCategoryTree,
   hasActiveCategoryFilters,
   parseCategoriesQuery,
} from '@/lib/admin/categories'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import {
   type FlatCategory,
   buildCategoryTree,
   subtreeProductCounts,
} from '@/lib/category-tree'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { CategoriesManager } from './components/categories-manager'

const CONTRACT_CATEGORIES = 'categories' as const

const SORT_ASCENDING = 'asc' as const
const PREVIOUS_TRANSLATION_KEY = 'previous' as const
const NEXT_TRANSLATION_KEY = 'next' as const

export const dynamic = 'force-dynamic'

export default async function CategoriesPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<CategoriesSearchParams>
}>) {
   await requireAdminPagePermission(CONTRACT_CATEGORIES)
   const params = (await searchParams) ?? {}
   const query = parseCategoriesQuery(params)
   const [t, commonT] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminCategories),
      getTranslations(MESSAGE_NAMESPACE.common),
   ])
   const categories = await prisma.category.findMany({
      select: {
         id: true,
         title: true,
         description: true,
         image: true,
         parentId: true,
         sortOrder: true,
         isActive: true,
         products: { select: { id: true } },
      },
      orderBy: [
         { sortOrder: SORT_ASCENDING },
         { title: SORT_ASCENDING },
         { id: SORT_ASCENDING },
      ],
   })

   const { counts: productCounts, total: totalProducts } =
      subtreeProductCounts(categories)

   const flat: FlatCategory[] = categories.map((category) => ({
      id: category.id,
      title: category.title,
      description: category.description,
      image: category.image,
      parentId: category.parentId,
      sortOrder: category.sortOrder,
      isActive: category.isActive,
      productCount: productCounts.get(category.id) ?? 0,
   }))
   const tree = buildCategoryTree(flat)
   const visibleTree = filterCategoryTree(tree, query)
   const visibleCount = countCategoryNodes(visibleTree)

   /* Pagination slices the pruned roots so a subtree never straddles pages.
      The page is clamped to the pruned tree, so a stale `?page=` after
      filtering lands on the last page instead of an empty one. */
   const totalPages = totalPagesFor(visibleTree.length, CATEGORIES_PAGE_SIZE)
   const page = clampPage(query.page, visibleTree.length, CATEGORIES_PAGE_SIZE)
   const pageTree = visibleTree.slice(
      (page - 1) * CATEGORIES_PAGE_SIZE,
      page * CATEGORIES_PAGE_SIZE
   )
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <CategoriesManager
            tree={pageTree}
            flat={flat}
            visibleCount={visibleCount}
            totalProducts={totalProducts}
            exportParams={params}
            sort={query.sort}
            hasActiveFilters={hasActiveCategoryFilters(query)}
         />

         <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
               {t('pageOf', {
                  page: nf.format(page),
                  totalPages: nf.format(totalPages),
               })}
            </span>
            <div className="flex gap-2">
               {page > 1 ? (
                  <Link
                     className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                     href={buildCategoriesPageUrl(params, page - 1)}
                  >
                     {commonT(PREVIOUS_TRANSLATION_KEY)}
                  </Link>
               ) : (
                  <span
                     aria-disabled="true"
                     className="rounded-lg border border-border px-3 py-2 text-muted-foreground/60"
                  >
                     {commonT(PREVIOUS_TRANSLATION_KEY)}
                  </span>
               )}
               {page < totalPages ? (
                  <Link
                     className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                     href={buildCategoriesPageUrl(params, page + 1)}
                  >
                     {commonT(NEXT_TRANSLATION_KEY)}
                  </Link>
               ) : (
                  <span
                     aria-disabled="true"
                     className="rounded-lg border border-border px-3 py-2 text-muted-foreground/60"
                  >
                     {commonT(NEXT_TRANSLATION_KEY)}
                  </span>
               )}
            </div>
         </div>
      </div>
   )
}
