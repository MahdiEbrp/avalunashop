import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import {
   PAYMENTS_PAGE_SIZE,
   type PaymentsSearchParams,
   buildPaymentWhere,
   buildPaymentsPageUrl,
   getPaymentBy,
   hasActivePaymentFilters,
   parsePaymentsQuery,
} from '@/lib/admin/payments'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { tehranWallDate } from '@/lib/tehran-time'
import { format } from 'date-fns-jalali'
import {
   CheckCircle2Icon,
   CreditCardIcon,
   TriangleAlertIcon,
   WalletIcon,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { PaymentFilters } from './components/filters'
import type { PaymentColumn } from './components/table'
import { PaymentTable } from './components/table'

const CONTRACT_PAYMENTS = 'payments' as const

const DATE_P_FORMAT = 'P' as const
const CONTRACT_TOMAN = 'toman' as const
const CONTRACT_EXPORTCOUNT = 'exportCount' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_SUCCESSFUL = 'successful' as const
const STATUS_SUCCESS = 'success' as const
const CONTRACT_FAILED = 'failed' as const
const STATUS_WARNING = 'warning' as const
const CONTRACT_REVENUE = 'revenue' as const
const PREVIOUS_TRANSLATION_KEY = 'previous' as const
const PAYMENT_FAILED = 'Failed' as const
const PAYMENT_DENIED = 'Denied' as const
const NEXT_TRANSLATION_KEY = 'next' as const

export const dynamic = 'force-dynamic'

export default async function PaymentsPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<PaymentsSearchParams>
}>) {
   await requireAdminPagePermission(CONTRACT_PAYMENTS)
   const params = (await searchParams) ?? {}
   const query = parsePaymentsQuery(params)
   const [t, commonT] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminPayments),
      getTranslations(MESSAGE_NAMESPACE.common),
   ])
   const where = buildPaymentWhere(query)

   /* Count first, then clamp: `skip` from the raw URL page is how
      `?page=999` rendered an empty table captioned past the end. */
   const filteredCount = await prisma.payment.count({ where })
   const page = clampPage(query.page, filteredCount, PAYMENTS_PAGE_SIZE)

   const [
      totalPayments,
      totalSuccessful,
      totalFailed,
      successfulAggregate,
      payments,
   ] = await Promise.all([
      prisma.payment.count(),
      prisma.payment.count({ where: { isSuccessful: true } }),
      /* `isSuccessful: false` also matches payments still Processing at the
         gateway; only terminal failures are «ناموفق». */
      prisma.payment.count({
         where: { status: { in: [PAYMENT_FAILED, PAYMENT_DENIED] } },
      }),
      prisma.payment.aggregate({
         _sum: { payable: true },
         where: { isSuccessful: true },
      }),
      prisma.payment.findMany({
         where,
         select: {
            id: true,
            number: true,
            status: true,
            payable: true,
            createdAt: true,
         },
         skip: (page - 1) * PAYMENTS_PAGE_SIZE,
         take: PAYMENTS_PAGE_SIZE,
         orderBy: getPaymentBy(query.sort),
      }),
   ])

   const totalPages = totalPagesFor(filteredCount, PAYMENTS_PAGE_SIZE)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   /* Unit doubles default aggregate() to null — treat it as "nothing yet". */
   const successfulAmount = successfulAggregate?._sum?.payable ?? 0
   const formattedPayments: PaymentColumn[] = payments.map((payment) => {
      const formattedDate = format(
         tehranWallDate(payment.createdAt),
         DATE_P_FORMAT
      )

      return {
         id: payment.id,
         number: t('paymentNumberItem', { number: nf.format(payment.number) }),
         status: payment.status,
         date: formattedDate,
         payable: commonT(CONTRACT_TOMAN, {
            amount: nf.format(Math.round(payment.payable)),
         }),
      }
   })

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle', { count: nf.format(filteredCount) })}
            description={t('pageDescription')}
            actions={
               <ExportMenu
                  count={filteredCount}
                  endpoint="/api/admin/payments/export"
                  filename="payments.csv"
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
            }
         />

         <AdminStats
            items={[
               {
                  id: CONTRACT_TOTAL,
                  label: t('statsTotal'),
                  value: nf.format(totalPayments),
                  icon: CreditCardIcon,
               },
               {
                  id: CONTRACT_SUCCESSFUL,
                  label: t('statsSuccess'),
                  value: nf.format(totalSuccessful),
                  tone: STATUS_SUCCESS,
                  icon: CheckCircle2Icon,
               },
               {
                  id: CONTRACT_FAILED,
                  label: t('statsFailed'),
                  value: nf.format(totalFailed),
                  tone: STATUS_WARNING,
                  icon: TriangleAlertIcon,
               },
               {
                  id: CONTRACT_REVENUE,
                  label: t('statsRevenue'),
                  value: nf.format(Math.round(successfulAmount)),
                  icon: WalletIcon,
               },
            ]}
         />

         <PaymentFilters />

         <PaymentTable
            data={formattedPayments}
            hasActiveFilters={hasActivePaymentFilters(query)}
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
                     href={buildPaymentsPageUrl(params, page - 1)}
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
                     href={buildPaymentsPageUrl(params, page + 1)}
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
