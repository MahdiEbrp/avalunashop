import { HeroSlider } from '@/components/home/hero-slider'
import { Breadcrumb } from '@/components/product/breadcrumb'
import { ProductCard } from '@/components/product/product-card'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { bannerHref } from '@/lib/banner-link'
import { bannerLiveWhere } from '@/lib/banners'
import {
   parseBrandSelection,
   resolveBrandSelection,
} from '@/lib/brand-selection'
import {
   getDiscoveryBrandCounts,
   getDiscoveryCategoryCounts,
} from '@/lib/catalog-discovery-counts'
import { resolveEffectiveAttributes } from '@/lib/effective-attributes'
import { activeFilterChips, activeFilterCount } from '@/lib/facet-display'
import prisma from '@/lib/prisma'
import {
   FACET_EXPANDED_PARAM,
   FILTERABLE_FACET_TYPES,
   buildAttributeFacetClauses,
   buildNumericFacetClauses,
   groupAttributeFacets,
   groupNumericFacets,
   isImpossibleRange,
   listingQuery,
   parseAttributeFilters,
   parseExpandedFacets,
   parseNumericRanges,
   rangeParamsOf,
   toggleFacetValue,
} from '@/lib/product-filters'
import type {
   ActiveAttributeFilters,
   ActiveNumericRanges,
   NumericValueRow,
} from '@/lib/product-filters'
import { VARIANT_CARD_INCLUDE, toProductSummary } from '@/lib/product-mapper'
import { stripShopBrandSuffix } from '@/lib/product-seo'
import { getRatingSummaries } from '@/lib/ratings'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { normalizeSearchInput, searchVariants } from '@/lib/search'
import { getStorefrontCategories } from '@/lib/storefront-categories'
import {
   categoryHref,
   listingHeading,
   resolveStorefrontCategory,
   storefrontCategoryTree,
} from '@/lib/storefront-category-tree'
import { sortByDisplayedPrice } from '@/lib/variants'
import {
   BadgeCheckIcon,
   ChevronLeftIcon,
   ChevronRightIcon,
   EllipsisIcon,
   LayoutGridIcon,
   PackageIcon,
   PackageSearchIcon,
   RotateCcwIcon,
   SearchIcon,
   ShieldCheckIcon,
   ShoppingBagIcon,
   SparklesIcon,
   StoreIcon,
   TruckIcon,
   XIcon,
} from 'lucide-react'
import type { Metadata } from 'next'
import { useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { CatalogFilters } from './components/catalog-filters'
import { ListingFilters } from './components/listing-filters'
import { SortBy } from './components/options'
import { ResponsiveFilters } from './components/responsive-filters'

const LIMIT_100000 = 100_000
const LIMIT_120 = 120
const LIMIT_80 = 80
const PAGE = 'page' as const
const INSENSITIVE = 'insensitive' as const
const PUBLISHED_2 = 'PUBLISHED' as const
const TRUE = 'true' as const
const PREVIOUS = 'previous' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const NEXT = 'next' as const
const SORT_DESCENDING = 'desc' as const
const MOST_EXPENSIVE = 'most_expensive' as const
const LEAST_EXPENSIVE = 'least_expensive' as const
const SORT_ASCENDING = 'asc' as const
const COMMA_SEPARATOR = ',' as const
const NUMBER_2 = 'NUMBER' as const
const CATEGORIES = 'categories' as const
const BRAND = 'brand' as const

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 12

type ProductsSearchParams = Record<string, string | string[] | undefined>

/** Listing filters kept across pagination; attribute keys hold value lists. */
type ProductsFilters = Record<string, string | string[] | undefined>

function toPage(raw: unknown): number {
   const parsed = typeof raw === 'string' ? Number.parseInt(raw, 10) : 1
   if (!Number.isFinite(parsed) || parsed < 1) return 1
   return Math.min(parsed, LIMIT_100000)
}

function toFilterValue(raw: unknown): string | undefined {
   return typeof raw === 'string' && raw.length > 0 && raw.length <= LIMIT_120
      ? raw
      : undefined
}

function toSearchQuery(raw: unknown): string | undefined {
   const value = toFilterValue(raw)
   return value ? normalizeSearchInput(value).slice(0, LIMIT_80) : undefined
}

function pageHref(page: number, filters: ProductsFilters) {
   const params = new URLSearchParams()

   for (const [key, value] of Object.entries(filters)) {
      if (Array.isArray(value)) {
         for (const entry of value) params.append(key, entry)
      } else if (value) {
         params.set(key, value)
      }
   }

   params.set(PAGE, String(page))
   const formatProductsParamsToString = () => {
      const formatted = `/products?${params.toString()}` as const
      return formatted
   }
   return formatProductsParamsToString()
}

/**
 * The listing URL with some filters dropped and pagination reset — how a
 * toolbar chip removes exactly one selection while every other filter,
 * the search phrase and the sort survive untouched.
 */
function listingHref(
   filters: ProductsFilters,
   omit: string[],
   overrides: ProductsFilters = {}
) {
   const params = new URLSearchParams()
   for (const [key, value] of Object.entries({ ...filters, ...overrides })) {
      if (omit.includes(key) || !value) continue
      if (Array.isArray(value)) {
         for (const entry of value) params.append(key, entry)
      } else {
         params.set(key, value)
      }
   }
   const query = params.toString()
   return query ? `/products?${query}` : '/products'
}

/** Page numbers to show: first, last, and a window around the current page. */
function paginationWindow(page: number, totalPages: number): (number | null)[] {
   const wanted = new Set(
      [1, totalPages, page - 1, page, page + 1].filter(
         (n) => n >= 1 && n <= totalPages
      )
   )
   const sorted = [...wanted].toSorted((a, b) => a - b)
   const window: (number | null)[] = []
   for (const n of sorted) {
      const previous = window.at(-1)
      if (typeof previous === 'number' && n - previous > 1) window.push(null)
      window.push(n)
   }
   return window
}

/**
 * Search terms expanded into the spellings Persian keyboards produce (see
 * `src/lib/search.ts`), as Prisma `OR` branches: title, description, brand
 * and keywords. `[]` when the query is empty, so the caller omits the
 * condition instead of sending an empty `OR: []`.
 */
function searchOrClauses(query: string | undefined) {
   const variants = query ? searchVariants(query) : []

   return variants.flatMap((variant) => [
      { title: { contains: variant, mode: INSENSITIVE } },
      {
         description: {
            contains: variant,
            mode: INSENSITIVE,
         },
      },
      {
         brand: {
            is: {
               title: {
                  contains: variant,
                  mode: INSENSITIVE,
               },
            },
         },
      },
      { keywords: { has: variant } },
   ])
}

/**
 * The catalogue accepts stable category ids and legacy category titles.
 *
 * It used to be pinned to a fixed list of women's-accessory categories from the
 * message file, so a new category never appeared in the shop and a product in it
 * was invisible even though the admin panel showed it as published.
 *
 * Brand ids and legacy exact titles are supported; `q` is fuzzy search.
 */
function buildProductsWhere(
   isAvailable: string | undefined,
   subtreeIds: string[] | undefined,
   brand: string[] | undefined,
   query: string | undefined
) {
   const or = searchOrClauses(query)

   return {
      /* Drafts and archived products never appear in the shop, regardless of
         the isAvailable filter. */
      status: PUBLISHED_2,
      isAvailable: isAvailable === TRUE ? true : undefined,
      ...(subtreeIds
         ? { categories: { some: { id: { in: subtreeIds } } } }
         : {}),
      ...(brand === undefined
         ? {}
         : {
              brand: {
                 is: { id: brand.length === 1 ? brand[0] : { in: brand } },
              },
           }),
      ...(or.length > 0 ? { OR: or } : {}),
   }
}

function ProductsPagination({
   page,
   totalPages,
   filters,
}: Readonly<{
   page: number
   totalPages: number
   filters: ProductsFilters
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)

   if (totalPages <= 1) return null
   const stepClass =
      'inline-flex min-h-11 items-center gap-1 rounded-xl bg-card px-4 text-sm font-medium shadow-card transition-colors hover:bg-secondary'
   const disabledClass =
      'inline-flex min-h-11 items-center gap-1 rounded-xl px-4 text-sm text-muted-foreground/50'
   return (
      <nav
         aria-label={t('paginationAria')}
         className="mb-12 mt-8 flex flex-wrap items-center justify-center gap-2"
      >
         {/* The numbers say it visually; this sentence says it to a screen
            reader in one breath instead of a list of bare digits. */}
         <span className="sr-only">
            {t('pageOf', {
               page: page.toLocaleString(PERSIAN_REGION_LOCALE),
               totalPages: totalPages.toLocaleString(PERSIAN_REGION_LOCALE),
            })}
         </span>
         {page > 1 ? (
            <Link href={pageHref(page - 1, filters)} className={stepClass}>
               <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
               {commonT(PREVIOUS)}
            </Link>
         ) : (
            <span aria-disabled="true" className={disabledClass}>
               <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
               {commonT(PREVIOUS)}
            </span>
         )}
         {paginationWindow(page, totalPages).map((entry, index) => (
            <PaginationEntry
               key={entry ?? `gap-${index}`}
               entry={entry}
               page={page}
               filters={filters}
            />
         ))}
         {page < totalPages ? (
            <Link href={pageHref(page + 1, filters)} className={stepClass}>
               {commonT(NEXT)}
               <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
         ) : (
            <span aria-disabled="true" className={disabledClass}>
               {commonT(NEXT)}
               <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
            </span>
         )}
      </nav>
   )
}

/** One numbered pagination slot: a gap, the current page, or a page link. */
function PaginationEntry({
   entry,
   page,
   filters,
}: Readonly<{
   entry: number | null
   page: number
   filters: ProductsFilters
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   if (entry === null)
      return (
         <span
            aria-hidden="true"
            className="inline-flex items-center px-1 text-muted-foreground"
         >
            <EllipsisIcon className="h-4 w-4" />
         </span>
      )
   const label = entry.toLocaleString(PERSIAN_REGION_LOCALE)
   if (entry === page)
      return (
         <span
            aria-current="page"
            className="inline-flex h-11 min-w-11 items-center justify-center rounded-xl bg-primary px-3 text-sm font-bold tabular-nums text-primary-foreground shadow-card"
         >
            {label}
         </span>
      )
   return (
      <Link
         href={pageHref(entry, filters)}
         aria-label={t('pageNumber', { page: label })}
         className="inline-flex h-11 min-w-11 items-center justify-center rounded-xl bg-card px-3 text-sm font-medium tabular-nums shadow-card transition-colors hover:bg-secondary"
      >
         {label}
      </Link>
   )
}

/**
 * Load the NUMBER rows behind the range controls. Split out of the component
 * because it is a plain query with no view state, and keeping it here holds
 * the component's cognitive complexity under the project's limit.
 */
async function loadNumericRows(
   definitions: { id: string }[],
   baseWhere: ReturnType<typeof buildProductsWhere>
): Promise<NumericValueRow[]> {
   /* Both branches resolve to `NumericValueRow[]`. Returning a bare `[]` on one
      path and a Prisma promise on the other makes the inferred return type a
      union, which the linter flags — correctly — once Prisma's real types are
      available instead of `any`. */
   if (definitions.length === 0) return []
   return await prisma.productAttributeValue.findMany({
      where: {
         product: baseWhere,
         definition: { id: { in: definitions.map((d) => d.id) } },
         valueNumber: { not: null },
      },
      select: {
         productId: true,
         valueNumber: true,
         definition: {
            select: { id: true, key: true, name: true, unit: true },
         },
      },
   })
}

/**
 * Read and validate the listing's own query parameters, and turn `sort` into
 * the Prisma `orderBy` it implies. Pure, so the component body stays a list of
 * "parse, load, render" steps rather than a pile of branches.
 */
function parseListingParams(params: ProductsSearchParams) {
   const sort = toFilterValue(params.sort)
   /* Price sorts cannot be a Prisma orderBy: the card shows the cheapest
      available variant's final price after discount, while `Product.price`
      is the undiscounted base — sorting by the column put a 210,000 card
      before a 185,000 one. The page sorts by displayed price instead. */
   let priceDirection: typeof SORT_ASCENDING | typeof SORT_DESCENDING | null =
      null
   if (sort === MOST_EXPENSIVE) priceDirection = SORT_DESCENDING
   else if (sort === LEAST_EXPENSIVE) priceDirection = SORT_ASCENDING
   const orderBy = [
      { isFeatured: SORT_DESCENDING },
      { createdAt: SORT_DESCENDING },
      { id: SORT_ASCENDING },
   ]
   return {
      sort,
      orderBy,
      priceDirection,
      isAvailable: toFilterValue(params.isAvailable),
      category: toFilterValue(params.category),
      brand:
         parseBrandSelection(params.brand).join(COMMA_SEPARATOR) || undefined,
      query: toSearchQuery(params.q),
      requestedPage: toPage(params.page),
   }
}

/**
 * Everything the listing needs to draw its filter controls: the category and
 * brand comboboxes, the chip facets and the numeric ranges.
 *
 * Facets come from everything matching the NON-attribute filters (search,
 * category, availability), so a chip list never narrows itself; only the
 * selected `attr.<key>` values constrain the result set. When a category is
 * selected, just the attributes linked to it are offered.
 *
 * Kept out of the component on purpose: it is pure data access, and inlining
 * it pushed the component's cognitive complexity past the project's limit.
 */
async function loadFacets(
   baseWhere: ReturnType<typeof buildProductsWhere>,
   category: string | undefined,
   activeAttributes: ActiveAttributeFilters,
   activeRanges: ActiveNumericRanges
) {
   /* Filtering by a category means filtering by everything under it *and* by
      the attributes that category inherits. `inheritedScope` is the set of
      definition ids reachable from the picked category's branch plus the
      globals; a global attribute has no category link at all, so a plain
      `categories.some` would hide it from every filtered listing. */
   const inheritedScope = category ? await scopedAttributeIds(category) : null

   const attributeScope = inheritedScope
      ? {
           OR: [
              { id: { in: inheritedScope } },
              /* A global applies even with no link, so it is in the set; the
                 `OR` above already covers it, and this branch keeps an
                 unlinked-but-effective attribute visible if the resolver's
                 output ever narrows. */
              { isGlobal: true },
           ],
        }
      : {}
   const [facetDefinitions, numericDefinitions] = await Promise.all([
      prisma.attributeDefinition.findMany({
         where: {
            isFilterable: true,
            isActive: true,
            type: { in: [...FILTERABLE_FACET_TYPES] },
            ...attributeScope,
         },
         select: { id: true },
      }),
      /* NUMBER definitions carry `unit` for the range control and are read
            from `valueNumber` instead of options, so they are queried
            separately rather than widening the chip select above. */
      prisma.attributeDefinition.findMany({
         where: {
            isFilterable: true,
            isActive: true,
            type: NUMBER_2,
            ...attributeScope,
         },
         select: { id: true, key: true, name: true, unit: true },
      }),
   ])
   const facetRows =
      facetDefinitions.length > 0
         ? await prisma.productAttributeValue.findMany({
              where: {
                 product: baseWhere,
                 definition: {
                    id: { in: facetDefinitions.map((d) => d.id) },
                 },
              },
              select: {
                 productId: true,
                 valueBoolean: true,
                 definition: {
                    select: { id: true, key: true, name: true, type: true },
                 },
                 option: {
                    select: {
                       id: true,
                       value: true,
                       label: true,
                       colorCode: true,
                    },
                 },
              },
           })
         : []
   return {
      facets: groupAttributeFacets(facetRows, activeAttributes),
      numericFacets: groupNumericFacets(
         await loadNumericRows(numericDefinitions, baseWhere),
         activeRanges
      ),
   }
}

/**
 * Definition ids a category inherits: its own links, every ancestor's, and
 * the globals.
 *
 * The resolver is the same one the publish gate and the product wizard use.
 * Reimplementing «also include the parent's» here is exactly how the four
 * copies of this rule diverged the first time.
 */
async function scopedAttributeIds(categoryId: string): Promise<string[]> {
   const [nodes, links, globals] = await Promise.all([
      prisma.category.findMany({ select: { id: true, parentId: true } }),
      prisma.categoryAttribute.findMany({
         include: {
            attribute: {
               select: {
                  id: true,
                  name: true,
                  key: true,
                  type: true,
                  unit: true,
                  isActive: true,
                  isGlobal: true,
                  isFilterable: true,
                  isRequired: true,
                  showOnProductPage: true,
                  groupId: true,
               },
            },
         },
      }),
      prisma.attributeDefinition.findMany({
         where: { isGlobal: true },
         select: {
            id: true,
            name: true,
            key: true,
            type: true,
            unit: true,
            isActive: true,
            isGlobal: true,
            isFilterable: true,
            isRequired: true,
            showOnProductPage: true,
            groupId: true,
         },
      }),
   ])

   return resolveEffectiveAttributes([categoryId], nodes, links, globals).map(
      (attribute) => attribute.id
   )
}

/**
 * The document title follows the heading: a category listing is titled with
 * the category («جوراب | آوالونا شاپ» via the root template), not the generic
 * «آوالونا شاپ | فروشگاه اکسسوری زنانه». No category keeps the shop title.
 */
export async function generateMetadata({
   searchParams,
}: Readonly<{
   searchParams: Promise<ProductsSearchParams>
}>): Promise<Metadata> {
   const params = (await searchParams) ?? {}
   const t = await getTranslations(MESSAGE_NAMESPACE.products)
   const categories = await getStorefrontCategories()
   const { categoryId } = resolveStorefrontCategory(
      categories,
      toFilterValue(params.category)
   )
   const heading = listingHeading(categories, categoryId, t('title'))
   if (heading.isCategory) {
      const title = stripShopBrandSuffix(heading.seoTitle ?? heading.title)
      const description =
         heading.seoDescription ??
         heading.description ??
         t('categoryDescription', { category: heading.title })
      return {
         title,
         description,
         openGraph: {
            title,
            description,
            images: heading.image ? [heading.image] : undefined,
         },
      }
   }
   /* A single selected brand is a brand landing page; its SEO overrides
      win over the generic listing copy, exactly like a category's. */
   const brandSelection = parseBrandSelection(params.brand)
   if (brandSelection.length === 1) {
      const brands = await prisma.brand.findMany({
         select: {
            id: true,
            title: true,
            description: true,
            logo: true,
            seoTitle: true,
            seoDescription: true,
         },
      })
      const [brandId] = resolveBrandSelection(brandSelection, brands)
      const brand = brands.find((row) => row.id === brandId)
      if (brand) {
         const title = stripShopBrandSuffix(
            brand.seoTitle?.trim() || brand.title
         )
         const description =
            brand.seoDescription?.trim() ||
            brand.description?.trim() ||
            t('categoryDescription', { category: brand.title })
         return {
            title,
            description,
            openGraph: {
               title,
               description,
               images: brand.logo ? [brand.logo] : undefined,
            },
         }
      }
   }
   return {
      title: heading.title,
      description: heading.description ?? t('description'),
   }
}

async function getCategoryBanners(
   categoryId: string | undefined,
   ancestorIds: string[],
   subtreeIds: string[] | undefined
) {
   if (!categoryId) return []
   const rows = await prisma.banner.findMany({
      where: {
         ...bannerLiveWhere(),
         placement: 'CATEGORY',
         OR: [
            { categories: { none: {} } },
            {
               categories: {
                  some: {
                     id: {
                        in: [categoryId, ...ancestorIds, ...(subtreeIds ?? [])],
                     },
                  },
               },
            },
         ],
      },
      select: {
         id: true,
         label: true,
         subtitle: true,
         ctaLabel: true,
         altText: true,
         image: true,
         mobileImage: true,
         linkUrl: true,
         categories: { select: { title: true } },
      },
      orderBy: [{ sortOrder: SORT_ASCENDING }, { createdAt: SORT_ASCENDING }],
      take: 7,
   })
   return rows.map((banner) => ({
      id: banner.id,
      label: banner.label,
      subtitle: banner.subtitle,
      ctaLabel: banner.ctaLabel,
      altText: banner.altText,
      image: banner.image,
      mobileImage: banner.mobileImage,
      href: bannerHref(banner.linkUrl, banner.categories[0]?.title),
   }))
}

/**
 * The listing header panel: breadcrumb, title, description and result
 * count on one calm surface washed with the brand accent token
 * (theme-aware in both light and dark), instead of a bare heading
 * floating on the page ground.
 */
function ProductsHeader({
   heading,
   totalProducts,
   categoryCount,
   brandCount,
}: Readonly<{
   heading: ReturnType<typeof listingHeading>
   totalProducts: number
   categoryCount: number
   brandCount: number
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   const footerT = useTranslations(MESSAGE_NAMESPACE.footer)
   const stats = [
      { icon: PackageIcon, value: totalProducts, label: t('statProducts') },
      {
         icon: LayoutGridIcon,
         value: categoryCount,
         label: t('statCategories'),
      },
      { icon: StoreIcon, value: brandCount, label: t('statBrands') },
   ]
   const promises = [
      { icon: BadgeCheckIcon, label: footerT('trustOriginality') },
      { icon: RotateCcwIcon, label: footerT('trustReturns') },
      { icon: TruckIcon, label: footerT('trustShipping') },
      { icon: ShieldCheckIcon, label: footerT('trustPayment') },
   ]
   return (
      <header className="bg-hero-wash relative mt-3 overflow-hidden rounded-3xl border border-border px-4 py-4 shadow-card sm:mt-4 sm:px-8 sm:py-8">
         <span
            aria-hidden="true"
            className="bg-dot-grid pointer-events-none absolute inset-y-0 end-0 w-1/2"
         />
         <ShoppingBagIcon
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 end-6 h-44 w-44 -rotate-12 text-digikala/10 md:h-56 md:w-56"
         />
         <div className="relative grid items-center gap-4 sm:gap-6 lg:grid-cols-2">
            <div>
               {heading.ancestors.length > 0 ? (
                  <Breadcrumb
                     className="mb-4"
                     items={[
                        ...heading.ancestors.map((ancestor) => ({
                           label: ancestor.title,
                           href: categoryHref(ancestor.id),
                        })),
                        { label: heading.title },
                     ]}
                  />
               ) : null}
               <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                  <SparklesIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('eyebrow')}
               </p>
               <h2 className="mt-3 text-2xl font-extrabold leading-snug text-card-foreground sm:text-3xl">
                  {heading.title}
               </h2>
               <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
                  {heading.description ??
                     (heading.isCategory
                        ? t('categoryDescription', {
                             category: heading.title,
                          })
                        : t('description'))}
               </p>
               <ul className="mt-4 flex flex-wrap gap-1.5">
                  {promises.map((promise) => (
                     <li
                        key={promise.label}
                        className="inline-flex items-center gap-1.5 rounded-full bg-card/70 px-3 py-1.5 text-2xs font-bold text-foreground shadow-card backdrop-blur md:text-xs"
                     >
                        <promise.icon
                           className="h-3.5 w-3.5 text-digikala"
                           aria-hidden="true"
                        />
                        {promise.label}
                     </li>
                  ))}
               </ul>
            </div>
            <div className="w-full max-w-md justify-self-start lg:justify-self-end">
               <p className="inline-flex items-center rounded-full bg-secondary px-3 py-1 text-xs font-semibold tabular-nums text-secondary-foreground">
                  {t('foundCount', {
                     count: totalProducts.toLocaleString(PERSIAN_REGION_LOCALE),
                  })}
               </p>
               {/* Catalog-size stats only once they say something; on a
                   five-product shop they advertise how small it is. */}
               {totalProducts >= 24 ? (
                  <ul className="mt-3 grid grid-cols-3 gap-2.5">
                     {stats.map((stat) => (
                        <li
                           key={stat.label}
                           className="flex flex-col items-center gap-1 rounded-2xl border border-border bg-card/80 px-2 py-4 text-center shadow-card backdrop-blur"
                        >
                           <stat.icon
                              className="h-5 w-5 text-digikala"
                              aria-hidden="true"
                           />
                           <span className="text-lg font-black tabular-nums text-card-foreground md:text-xl">
                              {stat.value.toLocaleString(PERSIAN_REGION_LOCALE)}
                           </span>
                           <span className="text-2xs font-semibold text-muted-foreground md:text-xs">
                              {stat.label}
                           </span>
                        </li>
                     ))}
                  </ul>
               ) : null}
            </div>
         </div>
      </header>
   )
}

type ProductsTranslator = Awaited<
   ReturnType<typeof getTranslations<'products'>>
>

/**
 * Every selection in force, as removable toolbar chips, plus their count
 * for the mobile filter trigger's badge. On a phone the facet list lives
 * in a drawer, so without this row the shopper cannot see — or undo —
 * what they filtered by. Each chip drops exactly its own parameter;
 * search, sort and the rest survive.
 */
function buildToolbarChips({
   t,
   filters,
   facetQuery,
   query,
   categoryId,
   categoryTitle,
   brands,
   selectedBrandIds,
   isAvailable,
   facets,
   numericFacets,
}: Readonly<{
   t: ProductsTranslator
   filters: ProductsFilters
   facetQuery: string
   query: string | undefined
   categoryId: string | undefined
   categoryTitle: string
   brands: { id: string; title: string }[]
   selectedBrandIds: string[] | undefined
   isAvailable: string | undefined
   facets: Awaited<ReturnType<typeof loadFacets>>['facets']
   numericFacets: Awaited<ReturnType<typeof loadFacets>>['numericFacets']
}>) {
   const selectedBrands = (selectedBrandIds ?? [])
      .map((id) => brands.find((row) => row.id === id))
      .filter((row) => row !== undefined)
   const toolbarChips: { key: string; label: string; href: string }[] = [
      ...(query
         ? [
              {
                 key: 'q',
                 label: t('resultsFor', { query }),
                 href: listingHref(filters, ['q']),
              },
           ]
         : []),
      ...(categoryId
         ? [
              {
                 key: 'category',
                 label: categoryTitle,
                 href: listingHref(filters, ['category']),
              },
           ]
         : []),
      ...selectedBrands.map((row) => {
         const remaining = selectedBrands
            .filter((other) => other.id !== row.id)
            .map((other) => other.id)
         return {
            key: `brand-${row.id}`,
            label: row.title,
            href:
               remaining.length > 0
                  ? listingHref(filters, [], {
                       brand: remaining.join(COMMA_SEPARATOR),
                    })
                  : listingHref(filters, ['brand']),
         }
      }),
      ...(isAvailable === TRUE
         ? [
              {
                 key: 'isAvailable',
                 label: t('availableOnly'),
                 href: listingHref(filters, ['isAvailable']),
              },
           ]
         : []),
      ...activeFilterChips(facets, (key, value) =>
         toggleFacetValue(facetQuery, key, value)
      ).map((chip) => ({
         key: `attr-${chip.key}-${chip.value}`,
         label: chip.label,
         href: chip.removeHref,
      })),
      ...numericFacets
         .filter(
            (facet) =>
               facet.selected.min !== undefined ||
               facet.selected.max !== undefined
         )
         .map((facet) => {
            const label = rangeChipLabel(t, facet)
            return {
               key: `range-${facet.key}`,
               label,
               href: listingHref(filters, [
                  `min_${facet.key}`,
                  `max_${facet.key}`,
               ]),
            }
         }),
   ]
   const activeFilterTotal =
      activeFilterCount(facets) +
      selectedBrands.length +
      (categoryId ? 1 : 0) +
      (isAvailable === TRUE ? 1 : 0) +
      numericFacets.filter(
         (facet) =>
            facet.selected.min !== undefined || facet.selected.max !== undefined
      ).length
   return { toolbarChips, activeFilterTotal }
}

/** The range chip's label for one selected numeric facet. */
function rangeChipLabel(
   t: ProductsTranslator,
   facet: Awaited<ReturnType<typeof loadFacets>>['numericFacets'][number]
) {
   const unit = facet.unit ? ` ${facet.unit}` : ''
   const { min, max } = facet.selected
   if (min !== undefined && max !== undefined)
      return t('rangeChip', {
         name: facet.name,
         min: `${min.toLocaleString(PERSIAN_REGION_LOCALE)}${unit}`,
         max: `${max.toLocaleString(PERSIAN_REGION_LOCALE)}${unit}`,
      })
   if (min !== undefined)
      return t('rangeChipFrom', {
         name: facet.name,
         min: `${min.toLocaleString(PERSIAN_REGION_LOCALE)}${unit}`,
      })
   return t('rangeChipTo', {
      name: facet.name,
      max: `${max?.toLocaleString(PERSIAN_REGION_LOCALE)}${unit}`,
   })
}

/**
 * One page of a price-sorted listing. Every match's price slice is read,
 * ordered by the displayed final price (cheapest available variant after
 * discount), then only the page's full rows are loaded and re-ordered to
 * match. The slice is four integers per variant, so this stays cheap at
 * catalogue scale while pagination remains exact.
 */
async function loadPriceSortedPage(
   where: ReturnType<typeof buildProductsWhere> & {
      AND?: ReturnType<typeof buildAttributeFacetClauses>
   },
   direction: 'asc' | 'desc',
   page: number
) {
   const rows = await prisma.product.findMany({
      where,
      select: {
         id: true,
         price: true,
         discount: true,
         stock: true,
         isAvailable: true,
         variants: {
            select: {
               price: true,
               discount: true,
               stock: true,
               isAvailable: true,
            },
         },
      },
   })
   const pageIds = sortByDisplayedPrice(rows, direction)
      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      .map((row) => row.id)
   if (pageIds.length === 0) return []
   const products = await prisma.product.findMany({
      where: { id: { in: pageIds } },
      include: { brand: true, categories: true, ...VARIANT_CARD_INCLUDE },
   })
   const byId = new Map(products.map((product) => [product.id, product]))
   return pageIds
      .map((id) => byId.get(id))
      .filter((product) => product !== undefined)
}

/** Empty listing state, with newest-product suggestions after a search. */
function EmptyListing({
   hasQuery,
   hasActiveFilters,
   suggestedSummaries,
}: Readonly<{
   hasQuery: boolean
   hasActiveFilters: boolean
   suggestedSummaries: ReturnType<typeof toProductSummary>[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed border-border bg-card px-6 py-14 text-center shadow-card">
         <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <PackageSearchIcon className="h-8 w-8" aria-hidden="true" />
         </span>
         <p className="mt-5 text-base font-bold text-card-foreground">
            {hasQuery ? t('noQueryResults') : t('noCategoryProducts')}
         </p>
         <p className="mt-2 max-w-sm text-sm leading-7 text-muted-foreground">
            {t('emptyHint')}
         </p>
         {hasActiveFilters ? (
            <Link
               href="/products"
               className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
               {t('browseAll')}
            </Link>
         ) : null}
         {suggestedSummaries.length > 0 ? (
            <div className="mt-8 w-full text-start">
               <p className="text-sm font-bold text-card-foreground">
                  {t('suggestedTitle')}
               </p>
               <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {suggestedSummaries.map((summary) => (
                     <ProductCard key={summary.id} product={summary} />
                  ))}
               </div>
            </div>
         ) : null}
      </div>
   )
}

/** Newest products offered when a search matches nothing. */
async function loadSuggestedSummaries() {
   const products = await prisma.product.findMany({
      where: { status: PUBLISHED_2, isAvailable: true },
      orderBy: [{ createdAt: SORT_DESCENDING }, { id: SORT_ASCENDING }],
      take: 4,
      include: { brand: true, categories: true, ...VARIANT_CARD_INCLUDE },
   })
   return products.map((product) => toProductSummary(product))
}

export default async function Products({
   searchParams,
}: Readonly<{
   searchParams: Promise<ProductsSearchParams>
}>) {
   const params = (await searchParams) ?? {}
   const t = await getTranslations(MESSAGE_NAMESPACE.products)
   const {
      sort,
      isAvailable,
      category,
      brand,
      query,
      requestedPage,
      orderBy,
      priceDirection,
   } = parseListingParams(params)
   const activeAttributes = parseAttributeFilters(params)
   const expandedFacets = parseExpandedFacets(
      toFilterValue(params[FACET_EXPANDED_PARAM])
   )
   const activeRanges = parseNumericRanges(params)
   const [categories, brands] = await Promise.all([
      getStorefrontCategories(),
      prisma.brand.findMany({
         where: { products: { some: { status: PUBLISHED_2 } } },
         select: { id: true, title: true },
         orderBy: { title: SORT_ASCENDING },
      }),
   ])
   const selectedBrandIds = brand
      ? resolveBrandSelection(parseBrandSelection(brand), brands)
      : undefined
   const { categoryId, subtreeIds } = resolveStorefrontCategory(
      categories,
      category
   )
   const heading = listingHeading(categories, categoryId, t('title'))
   /* CATEGORY-placement banners for this listing: unlinked ones show on
      every category, linked ones when the link is this category, an
      ancestor, or inside its subtree. */
   const categoryBanners = await getCategoryBanners(
      categoryId,
      heading.ancestors.map((ancestor) => ancestor.id),
      subtreeIds
   )
   const baseWhere = buildProductsWhere(
      isAvailable,
      subtreeIds,
      selectedBrandIds,
      query
   )

   /* Facets come from everything matching the NON-attribute filters (search,
      category, availability), so a chip list never narrows itself; only the
      selected `attr.<key>` values constrain the result set. When a category is
      selected, just the attributes linked to it are offered. */
   const { facets, numericFacets } = await loadFacets(
      baseWhere,
      categoryId,
      activeAttributes,
      activeRanges
   )
   /* A backwards range matches nothing by definition. Answering with an empty
      list looks like «no products fit» when the truth is «the URL is wrong»,
      so the page says so explicitly instead. */
   const impossibleRange = numericFacets.some((facet) =>
      isImpossibleRange(activeRanges[facet.key])
   )
   /* `buildNumericFacetClauses` already drops an impossible range, so the
      `where` below needs no guard of its own — `impossibleRange` exists purely
      to explain the empty result to the user. */
   const attributeClauses = [
      ...buildAttributeFacetClauses(activeAttributes, facets),
      ...buildNumericFacetClauses(activeRanges, numericFacets),
   ]
   const where =
      attributeClauses.length === 0
         ? baseWhere
         : { ...baseWhere, AND: attributeClauses }

   const categoryCountWhere = Object.fromEntries(
      Object.entries(where).filter(([key]) => key !== CATEGORIES)
   )
   const brandCountWhere = Object.fromEntries(
      Object.entries(where).filter(([key]) => key !== BRAND)
   )
   const [discoveryCategoryCounts, discoveryBrandCounts] = await Promise.all([
      getDiscoveryCategoryCounts(
         categoryCountWhere,
         categories.map(({ id, parentId }) => ({ id, parentId }))
      ),
      getDiscoveryBrandCounts(brandCountWhere),
   ])
   const totalProducts = await prisma.product.count({ where })

   const totalPages = Math.max(1, Math.ceil(totalProducts / PAGE_SIZE))
   const page =
      totalProducts > 0 ? Math.min(requestedPage, totalPages) : requestedPage
   const products = priceDirection
      ? await loadPriceSortedPage(where, priceDirection, page)
      : await prisma.product.findMany({
           where,
           orderBy,
           skip: (page - 1) * PAGE_SIZE,
           take: PAGE_SIZE,
           include: { brand: true, categories: true, ...VARIANT_CARD_INCLUDE },
        })

   const ratings = await getRatingSummaries(
      products.map((product) => product.id)
   )
   const summaries = products.map((product) =>
      toProductSummary(product, ratings.get(product.id))
   )

   const suggestedSummaries =
      query && summaries.length === 0 ? await loadSuggestedSummaries() : []

   /* Attribute selections as a flat record (`attr.<key>` → values) so
      pagination links and the search form's hidden inputs preserve them. */
   const attributeParams: ProductsFilters = Object.fromEntries(
      Object.entries(activeAttributes).map(([key, values]) => {
         const formatAttrKey = `attr.${key}` as const
         return [formatAttrKey, values]
      })
   )
   /* Numeric selections flatten the same way (`min_<key>` / `max_<key>`) so
      pagination and the search form preserve them too. */
   const rangeParams: ProductsFilters = rangeParamsOf(activeRanges)
   const filters: ProductsFilters = {
      q: query,
      sort,
      category,
      brand,
      isAvailable,
      ...rangeParams,
      ...attributeParams,
   }
   const baseQuery = listingQuery({
      q: query,
      sort,
      category,
      brand,
      isAvailable,
   })
   const facetQuery = listingQuery({
      q: query,
      sort,
      category,
      brand,
      isAvailable,
      attributes: activeAttributes,
      ranges: activeRanges,
      expandedFacets,
   })

   const { toolbarChips, activeFilterTotal } = buildToolbarChips({
      t,
      filters,
      facetQuery,
      query,
      categoryId,
      categoryTitle: heading.title,
      brands,
      selectedBrandIds,
      isAvailable,
      facets,
      numericFacets,
   })
   const hasActiveFilters = toolbarChips.length > 0

   return (
      <div dir="rtl" className="pb-4">
         <ProductsHeader
            heading={heading}
            totalProducts={totalProducts}
            categoryCount={categories.length}
            brandCount={brands.length}
         />
         {categoryBanners.length > 0 ? (
            <HeroSlider
               className="mt-5"
               ariaLabel={heading.title}
               previousLabel={t('prevSlide')}
               nextLabel={t('nextSlide')}
               defaultCtaLabel={t('browseAll')}
               banners={categoryBanners}
            />
         ) : null}
         {/* Toolbar: search and sort share one surface. The search field is
             borderless on a distinct token background; focus deepens that
             background instead of drawing a ring around the box. */}
         <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-border bg-card p-2 shadow-card md:flex-row md:items-center">
            <form
               action="/products"
               method="get"
               className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center"
            >
               <label htmlFor="product-search" className="sr-only">
                  {t('searchLabel')}
               </label>
               <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-secondary px-3.5 transition-colors focus-within:bg-accent">
                  <SearchIcon
                     className="h-4.5 w-4.5 shrink-0 text-muted-foreground"
                     aria-hidden="true"
                  />
                  <ControlInput
                     id="product-search"
                     name="q"
                     type="search"
                     maxLength={80}
                     defaultValue={query}
                     placeholder={t('searchPlaceholder')}
                     className="h-11 min-w-0 flex-1 rounded-none border-0 bg-transparent text-sm shadow-none outline-none placeholder:text-muted-foreground focus-visible:ring-0"
                  />
               </div>
               {sort ? (
                  <ControlInput type="hidden" name="sort" value={sort} />
               ) : null}
               {category ? (
                  <ControlInput
                     type="hidden"
                     name="category"
                     value={category}
                  />
               ) : null}
               {brand ? (
                  <ControlInput type="hidden" name="brand" value={brand} />
               ) : null}
               {isAvailable ? (
                  <ControlInput
                     type="hidden"
                     name="isAvailable"
                     value={isAvailable}
                  />
               ) : null}
               {Object.entries(rangeParams).map(([name, value]) => (
                  <ControlInput
                     key={name}
                     type="hidden"
                     name={name}
                     value={value}
                  />
               ))}
               {Object.entries(activeAttributes).flatMap(([key, values]) =>
                  values.map((value) => {
                     const formatKeyValue = () => {
                        const formatted = `${key}:${value}` as const
                        return formatted
                     }
                     const formatAttrKey = `attr.${key}` as const
                     return (
                        <ControlInput
                           key={formatKeyValue()}
                           type="hidden"
                           name={formatAttrKey}
                           value={value}
                        />
                     )
                  })
               )}
               <div className="flex shrink-0 items-center gap-2">
                  <ButtonBase
                     type="submit"
                     className="min-h-11 flex-1 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:flex-none"
                  >
                     {t('searchButton')}
                  </ButtonBase>
                  {query ? (
                     <Link
                        href={pageHref(1, {
                           sort,
                           category,
                           brand,
                           isAvailable,
                           ...rangeParams,
                           ...attributeParams,
                        })}
                        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                     >
                        <XIcon className="h-4 w-4" aria-hidden="true" />
                        {t('clearSearch')}
                     </Link>
                  ) : null}
               </div>
            </form>
            <div className="w-full shrink-0 md:w-60">
               <SortBy initialData={sort} />
            </div>
         </div>
         {hasActiveFilters ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
               <span className="text-xs font-semibold text-muted-foreground">
                  {t('facetActiveFilters')}
               </span>
               <ul
                  aria-label={t('facetActiveFilters')}
                  className="flex flex-wrap items-center gap-1.5"
               >
                  {toolbarChips.map((chip) => (
                     <li key={chip.key}>
                        <Link
                           href={chip.href}
                           aria-label={`${t('facetRemove')}: ${chip.label}`}
                           className="group inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary py-1 pe-2.5 ps-3.5 text-xs font-medium text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
                        >
                           {chip.label}
                           <XIcon
                              className="h-3.5 w-3.5 opacity-70 transition-opacity group-hover:opacity-100"
                              aria-hidden="true"
                           />
                        </Link>
                     </li>
                  ))}
               </ul>
               <Link
                  href={listingHref({ sort }, [])}
                  className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-semibold text-digikala transition-colors hover:bg-digikala-soft"
               >
                  {t('clearAllFilters')}
               </Link>
            </div>
         ) : null}
         <div className="mt-5 lg:grid lg:grid-cols-(--grid-listing) lg:items-start lg:gap-6">
            <ResponsiveFilters
               title={t('filtersTitle')}
               activeCount={activeFilterTotal}
               activeCountLabel={t('filtersCount', {
                  count: activeFilterTotal.toLocaleString(
                     PERSIAN_REGION_LOCALE
                  ),
               })}
            >
               <CatalogFilters
                  categories={storefrontCategoryTree(
                     categories.map((row) => ({
                        ...row,
                        productCount: discoveryCategoryCounts[row.id] ?? 0,
                     }))
                  )}
                  selectedId={categoryId}
                  categoryLabel={t('categoryFilterLabel')}
                  allCategoriesLabel={t('allCategories')}
                  brandLabel={t('brandFilterLabel')}
                  brands={brands.map((row) => ({
                     ...row,
                     productCount: discoveryBrandCounts[row.id] ?? 0,
                  }))}
                  brand={selectedBrandIds
                     ?.filter(Boolean)
                     .join(COMMA_SEPARATOR)}
                  isAvailable={isAvailable}
                  query={facetQuery}
               />
               <ListingFilters
                  facets={facets}
                  numericFacets={numericFacets}
                  query={facetQuery}
                  baseQuery={baseQuery}
                  expandedKeys={expandedFacets}
                  impossibleRange={impossibleRange}
                  labels={{
                     facetTitle: t('facetTitle'),
                     clearFacets: t('clearFacets'),
                     yes: t('facetYes'),
                     no: t('facetNo'),
                     more: t('facetMore'),
                     less: t('facetLess'),
                     activeFilters: t('facetActiveFilters'),
                     remove: t('facetRemove'),
                     rangeTitle: t('rangeTitle'),
                     rangeInvalid: t('rangeInvalid'),
                     rangeMin: t('rangeMin'),
                     rangeMax: t('rangeMax'),
                     rangeApply: t('rangeApply'),
                     rangeUnitHint: t('rangeUnitHint'),
                  }}
               />
            </ResponsiveFilters>
            <div className="min-w-0">
               {summaries.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                     {summaries.map((summary, index) => (
                        <ProductCard
                           key={summary.id}
                           product={summary}
                           eager={index < 4}
                        />
                     ))}
                  </div>
               ) : (
                  <EmptyListing
                     hasQuery={Boolean(
                        query ||
                        brand ||
                        Object.keys(activeAttributes).length > 0
                     )}
                     hasActiveFilters={hasActiveFilters}
                     suggestedSummaries={suggestedSummaries}
                  />
               )}
               <ProductsPagination
                  page={page}
                  totalPages={totalPages}
                  filters={filters}
               />
            </div>
         </div>
      </div>
   )
}
