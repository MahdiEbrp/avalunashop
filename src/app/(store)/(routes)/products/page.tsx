import { HeroSlider } from '@/components/home/hero-slider'
import { Heading } from '@/components/native/heading'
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
} from '@/lib/product-filters'
import type {
   ActiveAttributeFilters,
   ActiveNumericRanges,
   NumericValueRow,
} from '@/lib/product-filters'
import { VARIANT_CARD_INCLUDE, toProductSummary } from '@/lib/product-mapper'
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
import { SearchIcon } from 'lucide-react'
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
   return (
      <nav
         aria-label={t('paginationAria')}
         className="mb-10 flex items-center justify-center gap-3"
      >
         {page > 1 ? (
            <Link
               href={pageHref(page - 1, filters)}
               className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-muted"
            >
               {commonT(PREVIOUS)}
            </Link>
         ) : (
            <span
               aria-disabled="true"
               className="rounded-xl border border-border/50 px-4 py-2 text-sm text-muted-foreground/50"
            >
               {commonT(PREVIOUS)}
            </span>
         )}
         <span className="text-sm text-muted-foreground">
            {t('pageOf', {
               page: page.toLocaleString(PERSIAN_REGION_LOCALE),
               totalPages: totalPages.toLocaleString(PERSIAN_REGION_LOCALE),
            })}
         </span>
         {page < totalPages ? (
            <Link
               href={pageHref(page + 1, filters)}
               className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-muted"
            >
               {commonT(NEXT)}
            </Link>
         ) : (
            <span
               aria-disabled="true"
               className="rounded-xl border border-border/50 px-4 py-2 text-sm text-muted-foreground/50"
            >
               {commonT(NEXT)}
            </span>
         )}
      </nav>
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
   let orderBy:
      | { price: 'asc' | 'desc' }
      | ({ isFeatured: 'desc' } | { createdAt: 'desc' })[] = [
      { isFeatured: SORT_DESCENDING },
      { createdAt: SORT_DESCENDING },
   ]
   if (sort === MOST_EXPENSIVE) orderBy = { price: SORT_DESCENDING }
   else if (sort === LEAST_EXPENSIVE) orderBy = { price: SORT_ASCENDING }
   return {
      sort,
      orderBy,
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
   return {
      title: heading.title,
      description:
         heading.description ??
         (heading.isCategory
            ? t('categoryDescription', { category: heading.title })
            : t('description')),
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
                     id: { in: [categoryId, ...ancestorIds, ...(subtreeIds ?? [])] },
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
      orderBy: [
         { sortOrder: SORT_ASCENDING },
         { createdAt: SORT_ASCENDING },
      ],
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

export default async function Products({
   searchParams,
}: Readonly<{
   searchParams: Promise<ProductsSearchParams>
}>) {
   const params = (await searchParams) ?? {}
   const t = await getTranslations(MESSAGE_NAMESPACE.products)
   const { sort, isAvailable, category, brand, query, requestedPage, orderBy } =
      parseListingParams(params)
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
   const products = await prisma.product.findMany({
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

   return (
      <div dir="rtl">
         {heading.ancestors.length > 0 ? (
            <Breadcrumb
               className="mt-4"
               items={[
                  ...heading.ancestors.map((ancestor) => ({
                     label: ancestor.title,
                     href: categoryHref(ancestor.id),
                  })),
                  { label: heading.title },
               ]}
            />
         ) : null}
         <Heading
            title={heading.title}
            description={
               heading.description ??
               (heading.isCategory
                  ? t('categoryDescription', { category: heading.title })
                  : t('description'))
            }
         />
         {categoryBanners.length > 0 ? (
            <HeroSlider
               className="mb-5"
               ariaLabel={heading.title}
               previousLabel={t('prevSlide')}
               nextLabel={t('nextSlide')}
               banners={categoryBanners}
            />
         ) : null}
         <form
            action="/products"
            method="get"
            className="mb-5 flex flex-col gap-2 sm:flex-row"
         >
            <label htmlFor="product-search" className="sr-only">
               {t('searchLabel')}
            </label>
            <div className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3 focus-within:ring-2 focus-within:ring-ring">
               <SearchIcon
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
               />
               <ControlInput
                  id="product-search"
                  name="q"
                  type="search"
                  maxLength={80}
                  defaultValue={query}
                  placeholder={t('searchPlaceholder')}
                  className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
               />
            </div>
            {sort ? (
               <ControlInput type="hidden" name="sort" value={sort} />
            ) : null}
            {category ? (
               <ControlInput type="hidden" name="category" value={category} />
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
            <ButtonBase
               type="submit"
               className="min-h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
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
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm text-muted-foreground hover:bg-muted"
               >
                  {t('clearSearch')}
               </Link>
            ) : null}
         </form>
         <div className="mb-5 max-w-xs">
            <SortBy initialData={sort} />
         </div>
         <div className="lg:grid lg:grid-cols-(--grid-listing) lg:items-start lg:gap-6">
            <ResponsiveFilters title={t('filtersTitle')}>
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
               <div className="mb-4 flex items-center justify-between gap-3 text-sm text-muted-foreground">
                  <p>
                     {t('foundCount', {
                        count: totalProducts.toLocaleString(
                           PERSIAN_REGION_LOCALE
                        ),
                     })}
                  </p>
                  {query ? (
                     <p className="truncate">{t('resultsFor', { query })}</p>
                  ) : null}
               </div>
               {summaries.length > 0 ? (
                  <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-4">
                     {summaries.map((summary) => (
                        <ProductCard key={summary.id} product={summary} />
                     ))}
                  </div>
               ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
                     <p className="font-semibold">
                        {query ||
                        brand ||
                        Object.keys(activeAttributes).length > 0
                           ? t('noQueryResults')
                           : t('noCategoryProducts')}
                     </p>
                     <p className="mt-2 text-sm text-muted-foreground">
                        {t('emptyHint')}
                     </p>
                  </div>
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
