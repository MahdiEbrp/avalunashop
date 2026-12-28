import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { Button } from '@/components/admin/ui/button'
import {
   CODES_PAGE_SIZE,
   type CodesSearchParams,
   buildCodeWhere,
   buildCodesPageUrl,
   getCodeOrderBy,
   getCodeStatus,
   hasActiveCodesFilters,
   parseCodesQuery,
} from '@/lib/admin/codes'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { tehranWallDate } from '@/lib/tehran-time'
import { format } from 'date-fns-jalali'
import {
   BadgePercentIcon,
   CalendarClockIcon,
   CheckCircle2Icon,
   PlusIcon,
   TagsIcon,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { CodeFilters } from './components/filters'
import { type CodeColumn, CodesTable } from './components/table'

const CONTRACT_CODES = 'codes' as const

const DATE_P_FORMAT = 'P' as const
const CONTRACT_EXPORTCOUNT = 'exportCount' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_ACTIVE = 'active' as const
const STATUS_SUCCESS = 'success' as const
const CONTRACT_UPCOMING = 'upcoming' as const
const STATUS_WARNING = 'warning' as const
const CONTRACT_EXPIRED = 'expired' as const
const PREVIOUS_TRANSLATION_KEY = 'previous' as const
const NEXT_TRANSLATION_KEY = 'next' as const

export const dynamic = 'force-dynamic'

export default async function DiscountCodesPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<CodesSearchParams>
}>) {
   await requireAdminPagePermission(CONTRACT_CODES)
   const params = (await searchParams) ?? {}
   const query = parseCodesQuery(params)
   const now = new Date()
   const [t, commonT] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminCodes),
      getTranslations(MESSAGE_NAMESPACE.common),
   ])
   const where = buildCodeWhere(query, now)

   /* Count first, then clamp: `skip` from the raw URL page is how
      `?page=999` rendered an empty table captioned past the end. */
   const filteredCount = await prisma.discountCode.count({ where })
   const page = clampPage(query.page, filteredCount, CODES_PAGE_SIZE)

   const [totalCodes, activeCodes, upcomingCodes, expiredCodes, codes] =
      await Promise.all([
         prisma.discountCode.count(),
         prisma.discountCode.count({
            where: {
               startDate: { lte: now },
               endDate: { gte: now },
               stock: { gt: 0 },
            },
         }),
         prisma.discountCode.count({ where: { startDate: { gt: now } } }),
         prisma.discountCode.count({ where: { endDate: { lt: now } } }),
         prisma.discountCode.findMany({
            where,
            select: {
               id: true,
               code: true,
               description: true,
               percent: true,
               stock: true,
               minOrderAmount: true,
               maxUsesPerUser: true,
               startDate: true,
               endDate: true,
               _count: { select: { order: true } },
            },
            skip: (page - 1) * CODES_PAGE_SIZE,
            take: CODES_PAGE_SIZE,
            orderBy: getCodeOrderBy(query.sort),
         }),
      ])

   const totalPages = totalPagesFor(filteredCount, CODES_PAGE_SIZE)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   const formattedCodes: CodeColumn[] = codes.map((code) => ({
      id: code.id,
      code: code.code,
      description: code.description,
      percent: code.percent,
      stock: code.stock,
      minOrderAmount: code.minOrderAmount,
      maxUsesPerUser: code.maxUsesPerUser,
      validity: t('dateRange', {
         start: format(tehranWallDate(code.startDate), DATE_P_FORMAT),
         end: format(tehranWallDate(code.endDate), DATE_P_FORMAT),
      }),
      orders: code._count.order,
      status: getCodeStatus(code, now),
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
                     endpoint="/api/admin/codes/export"
                     filename="codes.csv"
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
                     <Link href="/admin/codes/new">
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
                  value: nf.format(totalCodes),
                  icon: TagsIcon,
               },
               {
                  id: CONTRACT_ACTIVE,
                  label: t('statsActive'),
                  value: nf.format(activeCodes),
                  tone: STATUS_SUCCESS,
                  icon: CheckCircle2Icon,
               },
               {
                  id: CONTRACT_UPCOMING,
                  label: t('statsUpcoming'),
                  value: nf.format(upcomingCodes),
                  tone: STATUS_WARNING,
                  icon: CalendarClockIcon,
               },
               {
                  id: CONTRACT_EXPIRED,
                  label: t('statsExpired'),
                  value: nf.format(expiredCodes),
                  icon: BadgePercentIcon,
               },
            ]}
         />

         <CodeFilters />

         <CodesTable
            data={formattedCodes}
            hasActiveFilters={hasActiveCodesFilters(query)}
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
                     href={buildCodesPageUrl(params, page - 1)}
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
                     href={buildCodesPageUrl(params, page + 1)}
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
