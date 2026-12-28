import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import {
   ORDERS_PAGE_SIZE,
   type OrdersSearchParams,
   buildOrderWhere,
   buildOrdersPageUrl,
   getOrderBy,
   hasActiveOrderFilters,
   parseOrdersQuery,
} from '@/lib/admin/orders'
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
   ShoppingCartIcon,
   TriangleAlertIcon,
   WalletIcon,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { OrderFilters } from './components/filters'
import type { OrderColumn } from './components/table'
import { OrderTable } from './components/table'

const CONTRACT_ORDERS = 'orders' as const

const DATE_P_FORMAT = 'P' as const
const CONTRACT_TOMAN = 'toman' as const
const CONTRACT_EXPORTCOUNT = 'exportCount' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_PAID = 'paid' as const
const STATUS_SUCCESS = 'success' as const
const CONTRACT_PENDING = 'pending' as const
const STATUS_WARNING = 'warning' as const
const CONTRACT_REVENUE = 'revenue' as const
const PREVIOUS_TRANSLATION_KEY = 'previous' as const
const NEXT_TRANSLATION_KEY = 'next' as const
const UNKNOWN_CUSTOMER = '—' as const
const REFUND_COMPLETED = 'RefundCompleted' as const
/* Unpaid is not the same as awaiting payment: a cancelled, denied or
   returned order keeps isPaid=false forever. Only orders still in the
   fulfilment flow can be waiting on money — including cash-on-delivery
   orders that are processing, shipped or delivered but not yet paid. */
const AWAITING_PAYMENT_STATUSES = [
   'PendingPayment',
   'Processing',
   'Shipped',
   'Delivered',
] as const

export const dynamic = 'force-dynamic'

export default async function OrdersPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<OrdersSearchParams>
}>) {
   await requireAdminPagePermission(CONTRACT_ORDERS)
   const params = (await searchParams) ?? {}
   const query = parseOrdersQuery(params)
   const [t, commonT] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminOrders),
      getTranslations(MESSAGE_NAMESPACE.common),
   ])
   const where = buildOrderWhere(query)

   /* Count first, then clamp: `skip` from the raw URL page is how
      `?page=999` rendered an empty table captioned past the end. */
   const filteredCount = await prisma.order.count({ where })
   const page = clampPage(query.page, filteredCount, ORDERS_PAGE_SIZE)

   const [
      totalOrders,
      paidCount,
      fullyRefunded,
      totalPending,
      revenueAggregate,
      refundAggregate,
      orders,
   ] = await Promise.all([
      prisma.order.count(),
      prisma.order.count({ where: { isPaid: true } }),
      /* Fully refunded orders are not paid orders any more; the amount
         comparison cannot be expressed in a Prisma count. */
      prisma.order.findMany({
         where: { isPaid: true, status: REFUND_COMPLETED },
         select: { payable: true, refund: { select: { amount: true } } },
      }),
      prisma.order.count({
         where: {
            isPaid: false,
            status: { in: [...AWAITING_PAYMENT_STATUSES] },
         },
      }),
      prisma.order.aggregate({
         _sum: { payable: true },
         where: { isPaid: true },
      }),
      /* Total sales is net of completed refunds (partial ones included). */
      prisma.refund.aggregate({
         _sum: { amount: true },
         where: { order: { status: REFUND_COMPLETED } },
      }),
      prisma.order.findMany({
         where,
         select: {
            id: true,
            number: true,
            createdAt: true,
            payable: true,
            isPaid: true,
            status: true,
            paymentMethodName: true,
            shippingMethodName: true,
            user: { select: { name: true, username: true, phone: true } },
            orderItems: {
               select: {
                  count: true,
                  variantTitle: true,
                  product: { select: { title: true, images: true } },
               },
            },
         },
         skip: (page - 1) * ORDERS_PAGE_SIZE,
         take: ORDERS_PAGE_SIZE,
         orderBy: getOrderBy(query.sort),
      }),
   ])

   const totalPages = totalPagesFor(filteredCount, ORDERS_PAGE_SIZE)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   /* Unit doubles default aggregate() to null — treat it as "no revenue yet". */
   const paidRevenue =
      (revenueAggregate?._sum?.payable ?? 0) -
      (refundAggregate?._sum?.amount ?? 0)
   const totalPaid =
      paidCount -
      fullyRefunded.filter(
         (order) => (order.refund?.amount ?? 0) >= order.payable
      ).length
   const formattedOrders: OrderColumn[] = orders.map((order) => {
      const formattedDate = format(
         tehranWallDate(order.createdAt),
         DATE_P_FORMAT
      )
      return {
         id: order.id,
         number: t('orderNumberItem', { number: nf.format(order.number) }),
         date: formattedDate,
         payable: commonT(CONTRACT_TOMAN, {
            amount: nf.format(Math.round(order.payable)),
         }),
         isPaid: order.isPaid,
         paymentMethodName: order.paymentMethodName,
         shippingMethodName: order.shippingMethodName,
         customer:
            order.user.name ??
            order.user.username ??
            order.user.phone ??
            UNKNOWN_CUSTOMER,
         items: (order.orderItems ?? []).map((item) => ({
            title: item.product.title,
            image: item.product.images?.[0] ?? null,
            count: item.count,
            variantTitle: item.variantTitle,
         })),
         itemCount: (order.orderItems ?? []).reduce(
            (sum, i) => sum + i.count,
            0
         ),
         status: order.status,
         createdAt: formattedDate,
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
                  endpoint="/api/admin/orders/export"
                  filename="orders.csv"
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
                  value: nf.format(totalOrders),
                  icon: ShoppingCartIcon,
               },
               {
                  id: CONTRACT_PAID,
                  label: t('statsPaid'),
                  value: nf.format(totalPaid),
                  tone: STATUS_SUCCESS,
                  icon: CheckCircle2Icon,
               },
               {
                  id: CONTRACT_PENDING,
                  label: t('statsPending'),
                  value: nf.format(totalPending),
                  tone: STATUS_WARNING,
                  icon: TriangleAlertIcon,
               },
               {
                  id: CONTRACT_REVENUE,
                  label: t('statsRevenue'),
                  value: nf.format(Math.round(paidRevenue)),
                  icon: WalletIcon,
               },
            ]}
         />

         <OrderFilters />

         <OrderTable
            data={formattedOrders}
            hasActiveFilters={hasActiveOrderFilters(query)}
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
                     href={buildOrdersPageUrl(params, page - 1)}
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
                     href={buildOrdersPageUrl(params, page + 1)}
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
