import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { Button } from '@/components/admin/ui/button'
import {
   BRANDS_PAGE_SIZE,
   type BrandsSearchParams,
   buildBrandWhere,
   buildBrandsPageUrl,
   getBrandOrderBy,
   hasActiveBrandFilters,
   parseBrandsQuery,
} from '@/lib/admin/brands'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   PackageCheckIcon,
   PackageIcon,
   PackageXIcon,
   PlusIcon,
   TagIcon,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { BrandFilters } from './components/filters'
import { type BrandColumn, BrandTable } from './components/table'

const CONTRACT_BRANDS = 'brands' as const

const CONTRACT_EXPORTCOUNT = 'exportCount' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_WITH_PRODUCTS = 'with-products' as const
const STATUS_SUCCESS = 'success' as const
const CONTRACT_WITHOUT_PRODUCTS = 'without-products' as const
const STATUS_WARNING = 'warning' as const
const DEFAULT_VARIANT = 'default' as const
const CONTRACT_PRODUCTS = 'products' as const
const PREVIOUS_TRANSLATION_KEY = 'previous' as const
const NEXT_TRANSLATION_KEY = 'next' as const

export const dynamic = 'force-dynamic'

export default async function BrandsPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<BrandsSearchParams>
}>) {
   await requireAdminPagePermission(CONTRACT_BRANDS)
   const params = (await searchParams) ?? {}
   const query = parseBrandsQuery(params)
   const [t, commonT] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminBrands),
      getTranslations(MESSAGE_NAMESPACE.common),
   ])
   const where = buildBrandWhere(query)

   /* Count first, then clamp: `skip` from the raw URL page is how
      `?page=999` rendered an empty table captioned past the end. */
   const filteredCount = await prisma.brand.count({ where })
   const page = clampPage(query.page, filteredCount, BRANDS_PAGE_SIZE)

   const [totalBrands, brandsWithProducts, totalProducts, brands] =
      await Promise.all([
         prisma.brand.count(),
         prisma.brand.count({ where: { products: { some: {} } } }),
         /* brandId is required, so every product belongs to exactly one brand. */
         prisma.product.count(),
         prisma.brand.findMany({
            where,
            select: {
               id: true,
               title: true,
               logo: true,
               _count: { select: { products: true } },
            },
            skip: (page - 1) * BRANDS_PAGE_SIZE,
            take: BRANDS_PAGE_SIZE,
            orderBy: getBrandOrderBy(query.sort),
         }),
      ])

   const totalPages = totalPagesFor(filteredCount, BRANDS_PAGE_SIZE)
   const brandsWithoutProducts = totalBrands - brandsWithProducts
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   const formattedBrands: BrandColumn[] = brands.map((brand) => ({
      id: brand.id,
      title: brand.title,
      products: brand._count.products,
      logo: brand.logo,
   }))

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle', { count: nf.format(filteredCount) })}
            description={t('pageDescription')}
            actions={
               <>
                  <ExportMenu
                     count={filteredCount}
                     endpoint="/api/admin/brands/export"
                     filename="brands.csv"
                     label={commonT(CONTRACT_EXPORTCOUNT, {
                        count: nf.format(filteredCount),
                     })}
                     formats={[
                        CONTRACT_XLSX,
                        CONTRACT_CSV_SEMICOLON,
                        CONTRACT_CSV,
                     ]}
                     params={params}
                  />
                  <Button type="button" asChild>
                     <Link href="/admin/brands/new">
                        <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />
                        {t('addNew')}
                     </Link>
                  </Button>
               </>
            }
         />

         <AdminStats
            items={[
               {
                  id: CONTRACT_TOTAL,
                  label: t('statsTotal'),
                  value: nf.format(totalBrands),
                  icon: TagIcon,
               },
               {
                  id: CONTRACT_WITH_PRODUCTS,
                  label: t('statsWithProducts'),
                  value: nf.format(brandsWithProducts),
                  tone: STATUS_SUCCESS,
                  icon: PackageCheckIcon,
               },
               {
                  id: CONTRACT_WITHOUT_PRODUCTS,
                  label: t('statsWithoutProducts'),
                  value: nf.format(brandsWithoutProducts),
                  tone:
                     brandsWithoutProducts > 0
                        ? STATUS_WARNING
                        : DEFAULT_VARIANT,
                  icon: PackageXIcon,
               },
               {
                  id: CONTRACT_PRODUCTS,
                  label: t('statsProducts'),
                  value: nf.format(totalProducts),
                  icon: PackageIcon,
               },
            ]}
         />

         <BrandFilters />

         <BrandTable
            data={formattedBrands}
            hasActiveFilters={hasActiveBrandFilters(query)}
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
                     href={buildBrandsPageUrl(params, page - 1)}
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
                     href={buildBrandsPageUrl(params, page + 1)}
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
