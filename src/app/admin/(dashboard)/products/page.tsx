import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminPageSection } from '@/components/admin/shared/page-shell'
import { PaginationBar } from '@/components/admin/shared/pagination-bar'
import { SegmentTabs } from '@/components/admin/shared/segment-tabs'
import { Button } from '@/components/admin/ui/button'
import { clampPage } from '@/lib/admin/list-query'
import {
   type ProductSearchParams,
   activeProductTab,
   buildProductOrderBy,
   buildProductPageHrefTemplate,
   buildProductSizeHrefTemplate,
   buildProductTabHref,
   buildProductWhere,
   hasProductFilters,
   parseProductPage,
   parseProductPageSize,
   parseProductSort,
} from '@/lib/admin/product-filters'
import { hasPermission } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { getSoldCounts } from '@/lib/sales'
import { PlusIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { LOW_STOCK_THRESHOLD } from './components/constants'
import { ProductsFilters } from './components/filters'
import { type ProductColumn } from './components/table'
import { ProductsTableShell } from './components/table-shell'

const SORT_ASCENDING = 'asc' as const
const EMPTY_VALUE_MARKER = '—' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const CSV_FORMATS_XLSX_CSV_S = 'csv' as const
const ALL_ID_ALL = 'all' as const
const ACTIVE = 'active' as const
const SUCCESS = 'success' as const
const AVAILABLE = 'available' as const
const LOW_ID_LOW = 'low' as const
const WARNING = 'warning' as const
const OUT_ID_OUT = 'out' as const
const DANGER = 'danger' as const
const DISCOUNTED = 'discounted' as const
const DISCOUNT_ENABLED_QUERY_VALUE = '1' as const
const PUBLISHED = 'PUBLISHED' as const
const DRAFT = 'DRAFT' as const
const ARCHIVED = 'ARCHIVED' as const
const TAB_DRAFT = 'draft' as const
const TAB_ARCHIVED = 'archived' as const
const STATUS_PUBLISHED = 'published' as const

export const dynamic = 'force-dynamic'

type SearchParams = ProductSearchParams

export default async function ProductsPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<SearchParams>
}>) {
   const actor = await requireAdminPagePermission('products')
   const params = (await searchParams) ?? {}
   const requestedPage = parseProductPage(params.page)
   const pageSize = parseProductPageSize(params.per)
   const categories = await prisma.category.findMany({
      select: { id: true, title: true, parentId: true },
      orderBy: { title: SORT_ASCENDING },
   })
   const where = buildProductWhere(params, categories)
   const filtersActive = hasProductFilters(params)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminProducts)

   /* Templates, not functions: `PaginationBar` is a Client Component and a
      function cannot cross that boundary. */
   const hrefTemplate = buildProductPageHrefTemplate(params)
   const sizeTemplate = buildProductSizeHrefTemplate(params)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

   /* Count first, then clamp: `?page=999` must land on the last page,
      not an empty table with a caption past the end. */
   const filteredCount = await prisma.product.count({ where })
   const page = clampPage(requestedPage, filteredCount, pageSize)

   const [
      totalProducts,
      totalAvailable,
      totalLowStock,
      totalOut,
      totalDiscounted,
      totalDraft,
      totalArchived,
      products,
      brands,
   ] = await Promise.all([
      prisma.product.count(),
      /* «فعال» means published AND available: a draft prepared with
         isAvailable=true is not selling, and neither is an archived row
         whose flag was never cleared. Stock/discount stats are likewise
         scoped to published products, matching their tabs. */
      prisma.product.count({
         where: { status: PUBLISHED, isAvailable: true },
      }),
      /* `gte: 1` to match the `stock=low` filter exactly: counting zero here
         made the badge say one number and the tab show another. */
      prisma.product.count({
         where: {
            status: PUBLISHED,
            stock: { gte: 1, lte: LOW_STOCK_THRESHOLD },
         },
      }),
      prisma.product.count({ where: { status: PUBLISHED, stock: 0 } }),
      prisma.product.count({
         where: { status: PUBLISHED, discount: { gt: 0 } },
      }),
      prisma.product.count({ where: { status: DRAFT } }),
      prisma.product.count({ where: { status: ARCHIVED } }),
      prisma.product.findMany({
         where,
         select: {
            id: true,
            title: true,
            price: true,
            discount: true,
            stock: true,
            status: true,
            isAvailable: true,
            brandId: true,
            images: true,
            categories: { select: { title: true } },
            brand: { select: { title: true } },
         },
         /* Whitelisted in `buildProductOrderBy`: an unchecked `?sort=` would
            reach Prisma as a column name. */
         orderBy: buildProductOrderBy(params),
         skip: (page - 1) * pageSize,
         take: pageSize,
      }),
      prisma.brand.findMany({
         select: { id: true, title: true },
         orderBy: { title: SORT_ASCENDING },
      }),
   ])

   /* Units actually sold: order lines from cancelled/pending/refunded/
      returned orders are not sales, and a line of 3 is 3 sales, not 1. */
   const soldCounts = await getSoldCounts(products.map((product) => product.id))
   const formattedProducts: ProductColumn[] = products.map((product) => ({
      id: product.id,
      title: product.title,
      priceValue: product.price,
      discountValue: product.discount,
      category: product.categories[0]?.title ?? EMPTY_VALUE_MARKER,
      brand: product.brand?.title ?? EMPTY_VALUE_MARKER,
      sales: soldCounts.get(product.id) ?? 0,
      stock: product.stock,
      status: product.status,
      isAvailable: product.isAvailable,
      image: product.images[0] ?? null,
   }))

   return (
      <AdminPageSection>
         <AdminPageHeader
            title={t('pageTitle', { count: nf.format(filteredCount) })}
            description={t('pageDescription')}
            actions={
               <>
                  <ExportMenu
                     count={filteredCount}
                     params={{ ...params }}
                     endpoint="/api/admin/products/export"
                     formats={[XLSX, CSV_SEMICOLON, CSV_FORMATS_XLSX_CSV_S]}
                     filename="products.csv"
                     label={t('exportCsvCount', {
                        count: nf.format(filteredCount),
                     })}
                  />
                  <Button asChild>
                     <Link href="/admin/products/new">
                        <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />{' '}
                        {t('addNew')}
                     </Link>
                  </Button>
               </>
            }
         />

         {/* The four stat cards are the table's quick filters now: same numbers,
             same questions, one control instead of a card row above the data. */}
         <SegmentTabs
            label={t('pageDescription')}
            activeId={activeProductTab(params)}
            tabs={[
               {
                  id: ALL_ID_ALL,
                  label: t('tabAll'),
                  count: nf.format(totalProducts),
                  href: buildProductTabHref(params, {}),
               },
               {
                  id: ACTIVE,
                  label: t('tabActive'),
                  count: nf.format(totalAvailable),
                  dot: SUCCESS,
                  href: buildProductTabHref(params, {
                     availability: AVAILABLE,
                     status: STATUS_PUBLISHED,
                  }),
               },
               {
                  id: LOW_ID_LOW,
                  label: t('tabLow'),
                  count: nf.format(totalLowStock),
                  dot: WARNING,
                  href: buildProductTabHref(params, {
                     stock: LOW_ID_LOW,
                     status: STATUS_PUBLISHED,
                  }),
               },
               {
                  id: OUT_ID_OUT,
                  label: t('tabOut'),
                  count: nf.format(totalOut),
                  dot: DANGER,
                  href: buildProductTabHref(params, {
                     stock: OUT_ID_OUT,
                     status: STATUS_PUBLISHED,
                  }),
               },
               {
                  id: DISCOUNTED,
                  label: t('tabDiscounted'),
                  count: nf.format(totalDiscounted),
                  href: buildProductTabHref(params, {
                     discount: DISCOUNT_ENABLED_QUERY_VALUE,
                     status: STATUS_PUBLISHED,
                  }),
               },
               {
                  id: TAB_DRAFT,
                  label: t('statusDraft'),
                  count: nf.format(totalDraft),
                  href: buildProductTabHref(params, { status: TAB_DRAFT }),
               },
               {
                  id: TAB_ARCHIVED,
                  label: t('statusArchived'),
                  count: nf.format(totalArchived),
                  href: buildProductTabHref(params, { status: TAB_ARCHIVED }),
               },
            ]}
         />

         <ProductsFilters categories={categories} brands={brands} />

         <ProductsTableShell
            data={formattedProducts}
            hasActiveFilters={filtersActive}
            sort={parseProductSort(params)}
            params={{ ...params }}
            canEditStock={hasPermission(actor.roles, 'inventory', 'write')}
         />

         <PaginationBar
            page={page}
            pageSize={pageSize}
            total={filteredCount}
            hrefTemplate={hrefTemplate}
            sizeTemplate={sizeTemplate}
            actions={
               <ExportMenu
                  count={filteredCount}
                  params={{ ...params }}
                  endpoint="/api/admin/products/export"
                  formats={[XLSX, CSV_SEMICOLON, CSV_FORMATS_XLSX_CSV_S]}
                  filename="products.csv"
                  label={t('exportCsvCount', {
                     count: nf.format(filteredCount),
                  })}
               />
            }
         />
      </AdminPageSection>
   )
}
