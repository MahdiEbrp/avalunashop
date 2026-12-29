import { LOW_STOCK_THRESHOLD } from '@/app/admin/(dashboard)/products/components/constants'
import type { Prisma } from '@/generated/prisma/client'
import { parsePageParam } from '@/lib/admin/list-query'
import { textSearchOr } from '@/lib/admin/search'
import { collectSubtreeIds } from '@/lib/category-tree'

const AVAILABLE = 'available' as const
const UNAVAILABLE = 'unavailable' as const
const DISCOUNT_ENABLED_QUERY_VALUE = '1' as const
const LOW_IF_PARAMS_STOCK_LO = 'low' as const
const OUT_IF_PARAMS_STOCK_OU = 'out' as const
const LIMIT_25 = 25
const LIMIT_50 = 50
const PERCENT_SCALE = 100
const SORT_ASCENDING = 'asc' as const
const SORT_DESCENDING = 'desc' as const
const SALES = 'sales' as const
const Q_Q = 'q' as const
const CATEGORY = 'category' as const
const BRAND = 'brand' as const
const AVAILABILITY = 'availability' as const
const DISCOUNT = 'discount' as const
const STOCK = 'stock' as const
const PER_PER = 'per' as const
const SORT = 'sort' as const
const DIR_QUERY_SET_DIR_DIR = 'dir' as const
const DISCOUNTED = 'discounted' as const
const ACTIVE = 'active' as const
const ALL_RETURN_ALL = 'all' as const
const PAGE = 'page' as const
const PAGE_2 = '{page}' as const
const ADMIN_PRODUCTS = '/admin/products' as const
const SIZE = '{size}' as const
const STATUS = 'status' as const
const DRAFT = 'draft' as const
const ARCHIVED = 'archived' as const
const PUBLISHED = 'published' as const

/**
 * The products list's URL contract, in one place.
 *
 * The page builds its Prisma `where` from these params, and the CSV route
 * builds the same `where` from the same params. Keeping one copy means the
 * export can never disagree with the table about what "filtered" means — a
 * class of bug that shows up as a file with 52 rows under a button that says
 * 124.
 */
export interface ProductSearchParams {
   q?: string
   category?: string
   brand?: string
   availability?: string
   /** `draft` | `published` | `archived` — the product lifecycle status. */
   status?: string
   discount?: string
   stock?: string
   page?: string
   per?: string
   /** Column key from `PRODUCT_SORT_KEYS`; anything else is ignored. */
   sort?: string
   /** `asc` or `desc`. Absent means the key's own default. */
   dir?: string
}

export function buildProductWhere(
   params: ProductSearchParams,
   categories?: { id: string; parentId: string | null }[]
): Prisma.ProductWhereInput {
   const where: Prisma.ProductWhereInput = {}

   const q = params.q?.trim()
   if (q) {
      where.OR = [
         ...textSearchOr(['title'], q),
         { id: { equals: q } },
         { variants: { some: { OR: textSearchOr(['sku'], q) } } },
      ]
   }

   if (params.category) {
      where.categories = {
         some: {
            id: categories
               ? { in: [...collectSubtreeIds(categories, params.category)] }
               : params.category,
         },
      }
   }
   if (params.brand) where.brandId = params.brand
   if (params.availability === AVAILABLE) where.isAvailable = true
   if (params.availability === UNAVAILABLE) where.isAvailable = false
   /* Lifecycle status is its own axis: a draft can be `isAvailable` and a
      published product can be unavailable, so neither flag implies the other. */
   if (params.status === DRAFT) where.status = 'DRAFT'
   if (params.status === PUBLISHED) where.status = 'PUBLISHED'
   if (params.status === ARCHIVED) where.status = 'ARCHIVED'
   if (params.discount === DISCOUNT_ENABLED_QUERY_VALUE)
      where.discount = { gt: 0 }
   /* The low-stock tab means "1 to the threshold". `lte` included zero, so a
      sold-out product counted as low *and* as out, the two tabs disagreed with
      their own counts, and the low-stock badge overstated the problem. */
   if (params.stock === LOW_IF_PARAMS_STOCK_LO) {
      where.stock = { gte: 1, lte: LOW_STOCK_THRESHOLD }
   }
   if (params.stock === OUT_IF_PARAMS_STOCK_OU) where.stock = { equals: 0 }

   return where
}

/** A page number from the URL: anything unparseable falls back to page 1. */
export function parseProductPage(raw: string | undefined): number {
   return parsePageParam(raw)
}

export const PRODUCT_PAGE_SIZES = [LIMIT_25, LIMIT_50, PERCENT_SCALE] as const
export const DEFAULT_PRODUCT_PAGE_SIZE = 25

/**
 * Rows per page from the URL. Only the three sizes the bar offers are honoured,
 * so `?per=1` cannot be used to hammer the database with tiny queries.
 */
export function parseProductPageSize(raw: string | undefined): number {
   const parsed = Number.parseInt(raw ?? '', 10)
   return PRODUCT_PAGE_SIZES.includes(
      parsed as (typeof PRODUCT_PAGE_SIZES)[number]
   )
      ? parsed
      : DEFAULT_PRODUCT_PAGE_SIZE
}

/**
 * The columns the table lets you sort by, and the Prisma field each one maps
 * to. A whitelist, not a lookup on the raw URL string: `orderBy` is passed
 * straight to Prisma, so an unchecked `?sort=` is a way to sort by — and thus
 * probe — a column the table never shows.
 *
 * Keys are the same identifiers the header cells use, so the URL, the
 * `aria-sort` and the `orderBy` cannot drift apart.
 */
export const PRODUCT_SORT_KEYS = {
   title: { field: 'title', defaultDir: 'asc' },
   priceValue: { field: 'price', defaultDir: 'desc' },
   stock: { field: 'stock', defaultDir: 'asc' },
   sales: { field: '_count', defaultDir: 'desc' },
   /* Sorting by a relation's field is not the same shape as the others, so it
      is described separately rather than forced into `field`. */
} as const satisfies Record<
   string,
   { field: string; defaultDir: 'asc' | 'desc' }
>

export type ProductSortKey = keyof typeof PRODUCT_SORT_KEYS
export type SortDirection = 'asc' | 'desc'

/** The newest-first order the list has always used, and still falls back to. */
export const DEFAULT_PRODUCT_ORDER: Prisma.ProductOrderByWithRelationInput[] = [
   { createdAt: 'desc' },
   { id: 'asc' },
]

export function isProductSortKey(
   value: string | undefined
): value is ProductSortKey {
   /* `in` walks the prototype chain, so `?sort=toString` (and
      `constructor`, `__proto__`) passed the whitelist and an undefined field
      reached Prisma's orderBy — a 500 from a hand-edited URL. Own keys only. */
   return value !== undefined && Object.hasOwn(PRODUCT_SORT_KEYS, value)
}

/**
 * A remembered sort: the column and direction the URL is asking for. Returns
 * `null` for "no sort", which is not the same as "sort by createdAt desc" —
 * the header needs to know that no column is the active one so it does not put
 * a triangle on a column the user never clicked.
 */
export function parseProductSort(
   params: ProductSearchParams
): { key: ProductSortKey; dir: SortDirection } | null {
   if (!isProductSortKey(params.sort)) return null

   const dir =
      params.dir === SORT_ASCENDING || params.dir === SORT_DESCENDING
         ? params.dir
         : PRODUCT_SORT_KEYS[params.sort].defaultDir

   return { key: params.sort, dir }
}

/** The Prisma `orderBy` for a remembered sort, or the default newest-first. */
export function buildProductOrderBy(
   params: ProductSearchParams
): Prisma.ProductOrderByWithRelationInput[] {
   const sort = parseProductSort(params)
   if (!sort) return DEFAULT_PRODUCT_ORDER

   /* `id` last makes the order total: without a unique tie-breaker, rows
      sharing a price/stock/title can repeat or vanish between pages. */
   if (sort.key === SALES)
      return [{ orders: { _count: sort.dir } }, { id: 'asc' }]

   /* A computed key is already assignable to Prisma's order-by shape; the
      assertion that used to be here was a no-op the linter was right to flag. */
   return [{ [PRODUCT_SORT_KEYS[sort.key].field]: sort.dir }, { id: 'asc' }]
}

function flipDirection(dir: SortDirection): SortDirection {
   return dir === SORT_ASCENDING ? SORT_DESCENDING : SORT_ASCENDING
}

/**
 * The href that sorts by `key`, flipping direction when it is already active.
 *
 * Sorting is not paging: `page` is dropped, because row 1 of a new order is a
 * different product and keeping the page would show the middle of the list.
 * Filters survive, which is the opposite of what a naive `href="/admin/products?sort=…"`
 * does.
 */
export function buildProductSortHref(
   params: ProductSearchParams,
   key: ProductSortKey
): string {
   const current = parseProductSort(params)
   const dir: SortDirection =
      current?.key === key
         ? flipDirection(current.dir)
         : PRODUCT_SORT_KEYS[key].defaultDir

   const query = new URLSearchParams()
   for (const name of [
      Q_Q,
      CATEGORY,
      BRAND,
      AVAILABILITY,
      STATUS,
      DISCOUNT,
      STOCK,
      PER_PER,
   ] as const) {
      const value = params[name]
      if (value) query.set(name, value)
   }
   query.set(SORT, key)
   query.set(DIR_QUERY_SET_DIR_DIR, dir)

   const formatAdminProductsQueryToString = () => {
      const formatted = `/admin/products?${query.toString()}` as const
      return formatted
   }
   return formatAdminProductsQueryToString()
}

/** True when at least one filter is narrowing the list. */
export function hasProductFilters(params: ProductSearchParams): boolean {
   return Boolean(
      params.q?.trim() ||
      params.category ||
      params.brand ||
      params.availability ||
      params.status ||
      params.discount === DISCOUNT_ENABLED_QUERY_VALUE ||
      params.stock
   )
}

/**
 * Which segment tab is selected. The tabs are filters, so the tab is derived
 * from the same params the query reads — there is no second source of truth to
 * fall out of sync with the table.
 */
export function activeProductTab(params: ProductSearchParams): string {
   if (params.stock === OUT_IF_PARAMS_STOCK_OU) return OUT_IF_PARAMS_STOCK_OU
   if (params.stock === LOW_IF_PARAMS_STOCK_LO) return LOW_IF_PARAMS_STOCK_LO
   if (params.discount === DISCOUNT_ENABLED_QUERY_VALUE) return DISCOUNTED
   if (params.status === DRAFT) return DRAFT
   if (params.status === ARCHIVED) return ARCHIVED
   if (params.availability === AVAILABLE) return ACTIVE
   return ALL_RETURN_ALL
}

/**
 * A URL template for the same list at another page, with `{page}` left for the
 * pager to fill in.
 *
 * Empty values are dropped so the address bar stays readable. The result is a
 * *string*, not a builder function: `PaginationBar` is a Client Component, and
 * a function handed to it from this Server Component is not serialisable —
 * that mismatch is what answered 500 on `/admin/products`.
 */
export function buildProductPageHrefTemplate(
   params: ProductSearchParams
): string {
   const query = new URLSearchParams()
   for (const [key, value] of Object.entries(params)) {
      /* `per` rides along: paging without it would silently reset the size. */
      if (value) query.set(key, value)
   }
   query.set(PAGE, PAGE_2)

   const formatAdminProductsQueryToString = () => {
      const formatted = `/admin/products?${query.toString()}` as const
      return formatted
   }
   return formatAdminProductsQueryToString()
}

/**
 * The href for one of the segment tabs.
 *
 * A tab is a *filter change*, not a fresh start: it keeps `q`, `category`,
 * `brand` and `per` and only swaps the filter it owns. The hardcoded hrefs did
 * the opposite — clicking «فقط فعال» silently dropped the search box you had
 * just typed into. `page` is dropped on purpose, because a narrower result set
 * may not have a page 4.
 */
export function buildProductTabHref(
   params: ProductSearchParams,
   tab: {
      availability?: string
      status?: string
      stock?: string
      discount?: string
   }
): string {
   const query = new URLSearchParams()

   /* Everything that is not a tab's own filter survives. The three filter keys
      are removed together: a tab sets at most one of them, and carrying the
      others would apply two filters at once (an «active» tab that also required
      `stock=out`, which is empty by construction). */
   /* `sort`/`dir` ride along too: switching from «همه» to «کم‌موجود» should
      keep the price ordering the user just chose, not silently reset it to
      newest-first. */
   for (const key of [
      Q_Q,
      CATEGORY,
      BRAND,
      PER_PER,
      SORT,
      DIR_QUERY_SET_DIR_DIR,
   ] as const) {
      const value = params[key]
      if (value) query.set(key, value)
   }
   for (const [key, value] of Object.entries(tab)) {
      if (value) query.set(key, value)
   }

   const qs = query.toString()

   const formatAdminProductsQs = () => {
      const formatted = `/admin/products?${qs}` as const
      return formatted
   }
   return qs ? formatAdminProductsQs() : ADMIN_PRODUCTS
}

/**
 * A URL template for the same list at another page size, with `{size}` left
 * for the picker. The page is pinned to 1 on purpose: staying on page 3 after
 * a resize can land the user on a page that no longer exists.
 */
export function buildProductSizeHrefTemplate(
   params: ProductSearchParams
): string {
   const query = new URLSearchParams()
   for (const [key, value] of Object.entries(params)) {
      /* `page` is replaced by the pinned 1 below, not carried through. */
      if (key !== PAGE && key !== PER_PER && value) query.set(key, value)
   }
   query.set(PER_PER, SIZE)
   query.set(PAGE, DISCOUNT_ENABLED_QUERY_VALUE)

   const formatAdminProductsQueryToString = () => {
      const formatted = `/admin/products?${query.toString()}` as const
      return formatted
   }
   return formatAdminProductsQueryToString()
}
