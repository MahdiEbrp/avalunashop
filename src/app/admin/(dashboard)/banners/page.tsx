import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { Button } from '@/components/admin/ui/button'
import {
   BANNERS_PAGE_SIZE,
   type BannerSearchParams,
   bannersPageUrl,
   buildBannerWhere,
   parseBannerQuery,
} from '@/lib/admin/banners'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import { bannerLiveWhere } from '@/lib/banners'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   CheckCircle2Icon,
   ImageIcon,
   LayersIcon,
   PlusIcon,
   XCircleIcon,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { BannerFilters } from './components/filters'
import { BannersTable } from './components/table'

const CONTRACT_BANNERS = 'banners' as const

const SORT_ASCENDING = 'asc' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_ACTIVE = 'active' as const
const STATUS_SUCCESS = 'success' as const
const CONTRACT_INACTIVE = 'inactive' as const
const CONTRACT_LINKED = 'linked' as const
const PREVIOUS_TRANSLATION_KEY = 'previous' as const
const NEXT_TRANSLATION_KEY = 'next' as const

export const dynamic = 'force-dynamic'

export default async function BannersPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<BannerSearchParams> }>) {
   await requireAdminPagePermission(CONTRACT_BANNERS)
   const params = (await searchParams) ?? {}
   const query = parseBannerQuery(params)
   const where = buildBannerWhere(query)
   const [t, commonT] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminBanners),
      getTranslations(MESSAGE_NAMESPACE.common),
   ])
   /* Count first, then clamp the page into range before querying rows. */
   const filtered = await prisma.banner.count({ where })
   const page = clampPage(query.page, filtered, BANNERS_PAGE_SIZE)
   const [total, active, linked, banners, order, categories] =
      await Promise.all([
         prisma.banner.count(),
         /* «فعال» = actually showing: on and inside the display window. */
         prisma.banner.count({ where: bannerLiveWhere() }),
         prisma.banner.count({ where: { categories: { some: {} } } }),
         prisma.banner.findMany({
            where,
            include: { categories: true },
            orderBy: [
               { sortOrder: SORT_ASCENDING },
               { createdAt: SORT_ASCENDING },
               { id: SORT_ASCENDING },
            ],
            skip: (page - 1) * BANNERS_PAGE_SIZE,
            take: BANNERS_PAGE_SIZE,
         }),
         prisma.banner.findMany({
            select: { id: true, sortOrder: true },
            orderBy: [
               { sortOrder: SORT_ASCENDING },
               { createdAt: SORT_ASCENDING },
               { id: SORT_ASCENDING },
            ],
         }),
         prisma.category.findMany({
            select: { id: true, title: true },
            orderBy: { title: SORT_ASCENDING },
         }),
      ])
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   const pages = totalPagesFor(filtered, BANNERS_PAGE_SIZE)
   const filtersActive = Boolean(query.q || query.status || query.category)
   return (
      <div className="min-w-0 space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle', { count: nf.format(filtered) })}
            description={t('pageDescription')}
            actions={
               <>
                  <ExportMenu
                     count={filtered}
                     endpoint="/api/admin/banners/export"
                     filename="banners.csv"
                     label={t('exportCsvCount', { count: nf.format(filtered) })}
                     formats={[
                        CONTRACT_XLSX,
                        CONTRACT_CSV_SEMICOLON,
                        CONTRACT_CSV,
                     ]}
                     params={{
                        q: query.q,
                        status: query.status,
                        category: query.category,
                     }}
                  />
                  <Button asChild>
                     <Link href="/admin/banners/new">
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
                  value: nf.format(total),
                  icon: ImageIcon,
               },
               {
                  id: CONTRACT_ACTIVE,
                  label: t('statsActive'),
                  value: nf.format(active),
                  tone: STATUS_SUCCESS,
                  icon: CheckCircle2Icon,
               },
               {
                  id: CONTRACT_INACTIVE,
                  label: t('statsInactive'),
                  value: nf.format(total - active),
                  icon: XCircleIcon,
               },
               {
                  id: CONTRACT_LINKED,
                  label: t('statsLinked'),
                  value: nf.format(linked),
                  icon: LayersIcon,
               },
            ]}
         />
         <BannerFilters categories={categories} />
         <BannersTable
            banners={banners}
            order={order}
            hasActiveFilters={filtersActive}
         />
         <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="min-w-0 text-muted-foreground">
               {t('pageOf', {
                  page: nf.format(page),
                  totalPages: nf.format(pages),
               })}
            </span>
            <div className="flex gap-2">
               {page > 1 ? (
                  <Link
                     className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                     href={bannersPageUrl(params, page - 1)}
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
               {page < pages ? (
                  <Link
                     className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                     href={bannersPageUrl(params, page + 1)}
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
