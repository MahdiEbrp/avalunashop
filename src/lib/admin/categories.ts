import type { CategoryNode } from '@/lib/category-tree'

const PERCENT_SCALE = 100
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const WITH = 'with' as const
const WITHOUT = 'without' as const
const FIRST_PAGE_QUERY_VALUE = '1' as const
const PERSIAN_LOCALE = 'fa' as const
const TITLE = 'title' as const
const PRODUCTS = 'products' as const

/**
 * Shared query contract for the admin categories list — used by the RSC page
 * (`/admin/categories`). The list is a tree, not a paginated table, so the
 * filters prune the tree instead of paging through rows.
 *
 * Supported params (all optional):
 *   q         title contains, case-insensitive (Persian)
 *   status    'active' | 'inactive'
 *   products  'with' | 'without' — keeps branches with / without products
 *   sort      'default' (ترتیب نمایش) | 'title' | 'products'
 *   page      1-based page number (non-numeric / <1 → 1); pages hold
 *             CATEGORIES_PAGE_SIZE root categories and their subtrees
 *
 * Pagination slices the pruned root list, never the rows, so a subtree
 * always stays on one page.
 *
 * A node survives when it matches every active filter, or when any of its
 * descendants survives — ancestors of a match are kept as containers so the
 * hierarchy stays navigable (same semantics as the previous client-side
 * search). Siblings are then sorted when `sort` is set.
 */

export const CATEGORIES_PAGE_SIZE = 12

export interface CategoriesSearchParams {
   q?: string
   status?: string
   products?: string
   sort?: string
   page?: string
}

export type CategorySort = 'default' | 'title' | 'products'

export interface CategoriesQuery {
   q?: string
   isActive?: boolean
   hasProducts?: boolean
   sort: CategorySort
   page: number
}

export const DEFAULT_CATEGORY_SORT: CategorySort = 'default'

const SORTS = new Set<CategorySort>(['default', 'title', 'products'])

function trim(value: string | undefined): string | undefined {
   const trimmed = value?.trim()

   return trimmed ? trimmed.slice(0, PERCENT_SCALE) : undefined
}

function statusFilter(value: string | undefined): boolean | undefined {
   if (value === ACTIVE) return true
   if (value === INACTIVE) return false

   return undefined
}

function productsFilter(value: string | undefined): boolean | undefined {
   if (value === WITH) return true
   if (value === WITHOUT) return false

   return undefined
}

export function parseCategoriesQuery(
   params: CategoriesSearchParams
): CategoriesQuery {
   const sort =
      params.sort && SORTS.has(params.sort as CategorySort)
         ? (params.sort as CategorySort)
         : DEFAULT_CATEGORY_SORT

   const requestedPage = Number.parseInt(params.page ?? FIRST_PAGE_QUERY_VALUE, 10)

   return {
      q: trim(params.q),
      isActive: statusFilter(params.status),
      hasProducts: productsFilter(params.products),
      sort,
      page:
         Number.isFinite(requestedPage) && requestedPage >= 1
            ? requestedPage
            : 1,
   }
}

/** Counts non-default filter state — sort «default» is free of charge. */
export const hasActiveCategoryFilters = (query: CategoriesQuery): boolean =>
   Boolean(
      query.q ||
      query.isActive !== undefined ||
      query.hasProducts !== undefined ||
      query.sort !== DEFAULT_CATEGORY_SORT
   )

function nodeMatches(
   node: CategoryNode,
   query: CategoriesQuery,
   loweredQuery: string | undefined
): boolean {
   if (
      loweredQuery &&
      !node.title.toLocaleLowerCase(PERSIAN_LOCALE).includes(loweredQuery)
   ) {
      return false
   }
   if (query.isActive !== undefined && node.isActive !== query.isActive) {
      return false
   }
   if (query.hasProducts !== undefined) {
      const hasProducts = node.productCount > 0

      if (hasProducts !== query.hasProducts) return false
   }

   return true
}

function sortSiblings(
   nodes: CategoryNode[],
   sort: CategorySort
): CategoryNode[] {
   if (sort === TITLE) {
      nodes.sort((a, b) => a.title.localeCompare(b.title, PERSIAN_LOCALE))
   } else if (sort === PRODUCTS) {
      nodes.sort(
         (a, b) =>
            b.productCount - a.productCount ||
            a.title.localeCompare(b.title, PERSIAN_LOCALE)
      )
   }
   /* 'default' keeps the incoming sortOrder (already applied by buildCategoryTree). */
   return nodes
}

/** Prunes the tree to the matching branches, sorting siblings when asked. */
export function filterCategoryTree(
   nodes: CategoryNode[],
   query: CategoriesQuery
): CategoryNode[] {
   const loweredQuery = query.q?.toLocaleLowerCase(PERSIAN_LOCALE)

   const walk = (node: CategoryNode): CategoryNode | null => {
      const children = node.children
         .map((child) => walk(child))
         .filter((child): child is CategoryNode => child !== null)

      if (nodeMatches(node, query, loweredQuery) || children.length > 0) {
         return { ...node, children: sortSiblings(children, query.sort) }
      }

      return null
   }

   return sortSiblings(
      nodes
         .map((node) => walk(node))
         .filter((node): node is CategoryNode => node !== null),
      query.sort
   )
}

/** Number of nodes in a pruned tree — used for the «دسته‌بندی‌ها (N)» header. */
export function countCategoryNodes(nodes: CategoryNode[]): number {
   return nodes.reduce(
      (count, node) => count + 1 + countCategoryNodes(node.children),
      0
   )
}

/** Raw-params page URL helper shared by the page footer links. */
export function buildCategoriesPageUrl(
   params: CategoriesSearchParams,
   page: number
) {
   const query = new URLSearchParams()
   for (const [key, value] of Object.entries({
      ...params,
      page: String(page),
   })) {
      if (value) query.set(key, value)
   }

   const formatAdminCategoriesQueryToString = () => {
      const formatted = `/admin/categories?${query.toString()}` as const
      return formatted
   }
   return formatAdminCategoriesQueryToString()
}
