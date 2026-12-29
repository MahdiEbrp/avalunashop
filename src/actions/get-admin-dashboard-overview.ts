/**
 * Data layer for the redesigned admin dashboard. Every export is a small,
 * independent query bundle so sections can fail in isolation (see
 * `src/lib/settle.ts`) — no function here throws on its own.
 */
import { type DashboardRange, bucketIndexFor } from '@/lib/dashboard-range'
import prisma from '@/lib/prisma'
import { EXCLUDED_SOLD_STATUSES } from '@/lib/sales'

const PERCENT_SCALE = 100
const LIMIT_60 = 60
const MILLISECONDS_PER_SECOND = 1000
const LIMIT_24 = 24
const PROCESSING = 'Processing' as const
const FAILED = 'Failed' as const
const DENIED = 'Denied' as const
const LIMIT_5 = 5
const SORT_DESCENDING = 'desc' as const
const PRODUCT_ID = 'productId' as const
const LIMIT_6 = 6
const ORDER = 'order' as const
const CUSTOMER = 'customer' as const
const FAILED_PAYMENT = 'failedPayment' as const
const REFUND_COMPLETED = 'RefundCompleted' as const
const PUBLISHED = 'PUBLISHED' as const

const refundTotal = (refunds: { amount: number }[]) =>
   refunds.reduce((sum, refund) => sum + refund.amount, 0)

/* A fully refunded order is no longer a paid order; a partial refund still
   leaves a sale, so it stays counted. */
const paidOrderCount = (
   orders: {
      payable: number
      status: string
      refund: { amount: number } | null
   }[]
) =>
   orders.filter(
      (order) =>
         order.status !== REFUND_COMPLETED ||
         (order.refund?.amount ?? 0) < order.payable
   ).length

const fullyRefundedCount = (
   orders: { payable: number; refund: { amount: number } | null }[]
) =>
   orders.filter((order) => (order.refund?.amount ?? 0) >= order.payable).length

export interface RevenuePoint {
   label: string
   current: number
   previous: number
}

export interface RevenueOverview {
   points: RevenuePoint[]
   currentTotal: number
   previousTotal: number
   currentOrders: number
   previousOrders: number
}

export const getRevenueOverview = async (
   range: DashboardRange
): Promise<RevenueOverview> => {
   /* Revenue is net of completed refunds. A refund is attributed to the
      window in which it completed (`Refund.updatedAt` is stamped by the
      decision that completes it), not back-dated to the order: the money
      left the shop on the completion date, and rewriting a closed period
      would make last month's chart change under the operator. */
   const [currentPaid, previousPaid, currentRefunds, previousRefunds] =
      await Promise.all([
         prisma.order.findMany({
            where: {
               isPaid: true,
               createdAt: { gte: range.from, lt: range.to },
            },
            select: {
               createdAt: true,
               payable: true,
               status: true,
               refund: { select: { amount: true } },
            },
         }),
         prisma.order.findMany({
            where: {
               isPaid: true,
               createdAt: { gte: range.previousFrom, lt: range.previousTo },
            },
            select: {
               createdAt: true,
               payable: true,
               status: true,
               refund: { select: { amount: true } },
            },
         }),
         prisma.refund.findMany({
            where: {
               order: { status: REFUND_COMPLETED },
               updatedAt: { gte: range.from, lt: range.to },
            },
            select: { amount: true, updatedAt: true },
         }),
         prisma.refund.findMany({
            where: {
               order: { status: REFUND_COMPLETED },
               updatedAt: { gte: range.previousFrom, lt: range.previousTo },
            },
            select: { amount: true, updatedAt: true },
         }),
      ])

   const points: RevenuePoint[] = range.buckets.map((bucket) => ({
      label: bucket.label,
      current: 0,
      previous: 0,
   }))

   /* Clamp instead of branch so clock-skewed orders still land in a bucket. */
   const clamp = (index: number) =>
      Math.min(Math.max(index, 0), points.length - 1)

   for (const order of currentPaid) {
      points[clamp(bucketIndexFor(range, order.createdAt))].current +=
         order.payable
   }
   for (const order of previousPaid) {
      points[
         clamp(bucketIndexFor(range, order.createdAt, range.previousFrom))
      ].previous += order.payable
   }
   for (const refund of currentRefunds) {
      points[clamp(bucketIndexFor(range, refund.updatedAt))].current -=
         refund.amount
   }
   for (const refund of previousRefunds) {
      points[
         clamp(bucketIndexFor(range, refund.updatedAt, range.previousFrom))
      ].previous -= refund.amount
   }

   const currentTotal =
      currentPaid.reduce((sum, order) => sum + order.payable, 0) -
      refundTotal(currentRefunds)
   const previousTotal =
      previousPaid.reduce((sum, order) => sum + order.payable, 0) -
      refundTotal(previousRefunds)
   return {
      points,
      currentTotal,
      previousTotal,
      currentOrders: paidOrderCount(currentPaid),
      previousOrders: paidOrderCount(previousPaid),
   }
}

export interface KpiMetric {
   value: number
   /** `null` whenever the previous window has no baseline — never a fake +100%. */
   deltaPct: number | null
}

export interface DashboardKpis {
   revenue: KpiMetric
   paidOrders: KpiMetric
   successfulPayments: KpiMetric
   newCustomers: KpiMetric
}

const monthDelta = (current: number, previous: number): number | null =>
   previous > 0
      ? Math.round(((current - previous) / previous) * PERCENT_SCALE)
      : null

export const getDashboardKpis = async (
   range: DashboardRange
): Promise<DashboardKpis> => {
   const currentWindow = { gte: range.from, lt: range.to }
   /* Deltas compare like with like: the previous window is clipped to the
      portion of the current window that has elapsed, so a partial today
      is not measured against a complete yesterday. */
   const previousWindow = {
      gte: range.previousFrom,
      lt: range.previousComparableTo,
   }

   const [
      revenueCurrent,
      revenuePrevious,
      refundsCurrent,
      refundsPrevious,
      paidOrdersCurrent,
      paidOrdersPrevious,
      fullyRefundedCurrent,
      fullyRefundedPrevious,
      paymentsCurrent,
      paymentsPrevious,
      customersCurrent,
      customersPrevious,
   ] = await Promise.all([
      prisma.order.aggregate({
         _sum: { payable: true },
         where: { isPaid: true, createdAt: currentWindow },
      }),
      prisma.order.aggregate({
         _sum: { payable: true },
         where: { isPaid: true, createdAt: previousWindow },
      }),
      /* Completed refunds are deducted in the window they completed in,
         matching the revenue chart's attribution. */
      prisma.refund.aggregate({
         _sum: { amount: true },
         where: {
            order: { status: REFUND_COMPLETED },
            updatedAt: currentWindow,
         },
      }),
      prisma.refund.aggregate({
         _sum: { amount: true },
         where: {
            order: { status: REFUND_COMPLETED },
            updatedAt: previousWindow,
         },
      }),
      prisma.order.count({
         where: { isPaid: true, createdAt: currentWindow },
      }),
      prisma.order.count({
         where: { isPaid: true, createdAt: previousWindow },
      }),
      /* Fully refunded orders stop counting as paid orders. Prisma cannot
         compare `refund.amount` to `payable` in a count, so the (small)
         refunded set is read and compared here. */
      prisma.order.findMany({
         where: {
            isPaid: true,
            status: REFUND_COMPLETED,
            createdAt: currentWindow,
         },
         select: { payable: true, refund: { select: { amount: true } } },
      }),
      prisma.order.findMany({
         where: {
            isPaid: true,
            status: REFUND_COMPLETED,
            createdAt: previousWindow,
         },
         select: { payable: true, refund: { select: { amount: true } } },
      }),
      prisma.payment.count({
         where: { isSuccessful: true, createdAt: currentWindow },
      }),
      prisma.payment.count({
         where: { isSuccessful: true, createdAt: previousWindow },
      }),
      prisma.user.count({
         where: { createdAt: currentWindow, roles: { none: {} } },
      }),
      prisma.user.count({
         where: { createdAt: previousWindow, roles: { none: {} } },
      }),
   ])

   const revenueCurrentValue =
      (revenueCurrent._sum.payable ?? 0) - (refundsCurrent?._sum?.amount ?? 0)
   const revenuePreviousValue =
      (revenuePrevious._sum.payable ?? 0) - (refundsPrevious?._sum?.amount ?? 0)
   const paidOrdersCurrentValue =
      paidOrdersCurrent - fullyRefundedCount(fullyRefundedCurrent)
   const paidOrdersPreviousValue =
      paidOrdersPrevious - fullyRefundedCount(fullyRefundedPrevious)

   return {
      revenue: {
         value: revenueCurrentValue,
         deltaPct: monthDelta(revenueCurrentValue, revenuePreviousValue),
      },
      paidOrders: {
         value: paidOrdersCurrentValue,
         deltaPct: monthDelta(paidOrdersCurrentValue, paidOrdersPreviousValue),
      },
      successfulPayments: {
         value: paymentsCurrent,
         deltaPct: monthDelta(paymentsCurrent, paymentsPrevious),
      },
      newCustomers: {
         value: customersCurrent,
         deltaPct: monthDelta(customersCurrent, customersPrevious),
      },
   }
}

/** «نیازمند توجه»: every chip is a live, right-now count. */
export interface AttentionCounts {
   /** Fresh paid orders still in «در حال پردازش» (not yet overdue). */
   pendingProcessing: number
   /** Paid orders sitting in processing for more than 72 hours. */
   delayedShipments: number
   /** Failed/denied payments in the last 30 days. */
   failedPayments: number
   /** Available products at or below the low-stock threshold. */
   lowStockProducts: number
}

export const LOW_STOCK_THRESHOLD = 3
export const DELAYED_SHIPMENT_HOURS = 72
export const FAILED_PAYMENT_WINDOW_DAYS = 30

export const getNeedsAttention = async (
   now: Date = new Date()
): Promise<AttentionCounts> => {
   const delayedBefore = new Date(
      now.getTime() -
         DELAYED_SHIPMENT_HOURS * LIMIT_60 * LIMIT_60 * MILLISECONDS_PER_SECOND
   )
   const failedSince = new Date(
      now.getTime() -
         FAILED_PAYMENT_WINDOW_DAYS *
            LIMIT_24 *
            LIMIT_60 *
            LIMIT_60 *
            MILLISECONDS_PER_SECOND
   )

   /* Paid orders only: COD sits in Processing unpaid by design and must not
      read as a late shipment. The clock starts when the order entered
      Processing (latest OrderEvent into that status), not at checkout —
      an order paid days after creation is not instantly overdue. Legacy
      rows without the event fall back to createdAt. */
   const processingOrders = prisma.order.findMany({
      where: { status: PROCESSING, isPaid: true },
      select: {
         createdAt: true,
         events: {
            where: { toStatus: PROCESSING },
            orderBy: { createdAt: SORT_DESCENDING },
            take: 1,
            select: { createdAt: true },
         },
      },
   })
   const [processing, failedPayments, lowStockProducts] = await Promise.all([
      processingOrders,
      prisma.payment.count({
         where: {
            status: { in: [FAILED, DENIED] },
            createdAt: { gte: failedSince },
         },
      }),
      prisma.product.count({
         where: {
            status: PUBLISHED,
            isAvailable: true,
            stock: { lte: LOW_STOCK_THRESHOLD },
         },
      }),
   ])

   const enteredProcessingAt = processing.map(
      (order) => order.events[0]?.createdAt ?? order.createdAt
   )
   return {
      pendingProcessing: enteredProcessingAt.filter(
         (enteredAt) => enteredAt >= delayedBefore
      ).length,
      delayedShipments: enteredProcessingAt.filter(
         (enteredAt) => enteredAt < delayedBefore
      ).length,
      failedPayments,
      lowStockProducts,
   }
}

export interface RecentOrder {
   id: string
   number: number
   customerName: string | null
   payable: number
   status: string
   isPaid: boolean
   createdAt: Date
}

export const getRecentOrders = async (
   take = LIMIT_5
): Promise<RecentOrder[]> => {
   const orders = await prisma.order.findMany({
      orderBy: { createdAt: SORT_DESCENDING },
      take,
      select: {
         id: true,
         number: true,
         payable: true,
         status: true,
         isPaid: true,
         createdAt: true,
         user: { select: { name: true, email: true, phone: true } },
      },
   })

   return orders.map((order) => ({
      id: order.id,
      number: order.number,
      customerName: order.user.name ?? order.user.email ?? order.user.phone,
      payable: order.payable,
      status: order.status,
      isPaid: order.isPaid,
      createdAt: order.createdAt,
   }))
}

export interface TopProduct {
   productId: string
   title: string
   image: string | null
   quantity: number
}

export const getTopProducts = async (
   range: DashboardRange,
   take = LIMIT_5
): Promise<TopProduct[]> => {
   const grouped = await prisma.orderItem.groupBy({
      by: [PRODUCT_ID],
      where: {
         order: {
            isPaid: true,
            status: { notIn: [...EXCLUDED_SOLD_STATUSES] },
            createdAt: { gte: range.from, lt: range.to },
         },
      },
      _sum: { count: true },
      orderBy: { _sum: { count: SORT_DESCENDING } },
      take,
   })

   if (grouped.length === 0) return []

   const products = await prisma.product.findMany({
      where: { id: { in: grouped.map((group) => group.productId) } },
      select: { id: true, title: true, images: true },
   })
   const byId = new Map(products.map((product) => [product.id, product]))

   return grouped.map((group) => {
      const product = byId.get(group.productId)
      return {
         productId: group.productId,
         title: product?.title ?? '',
         image: product?.images[0] ?? null,
         quantity: group._sum.count ?? 0,
      }
   })
}

export type ActivityKind = 'order' | 'customer' | 'failedPayment'

export interface ActivityItem {
   id: string
   kind: ActivityKind
   /** Order/payment number or the customer's display name. */
   reference: string
   at: Date
}

export const getRecentActivity = async (
   range: DashboardRange,
   take = LIMIT_6
): Promise<ActivityItem[]> => {
   const inRange = { gte: range.from, lt: range.to }

   const [orders, users, failedPayments] = await Promise.all([
      prisma.order.findMany({
         where: { createdAt: inRange },
         orderBy: { createdAt: SORT_DESCENDING },
         take,
         select: { id: true, number: true, createdAt: true },
      }),
      prisma.user.findMany({
         where: { createdAt: inRange, roles: { none: {} } },
         orderBy: { createdAt: SORT_DESCENDING },
         take,
         select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            createdAt: true,
         },
      }),
      prisma.payment.findMany({
         where: {
            status: { in: [FAILED, DENIED] },
            createdAt: inRange,
         },
         orderBy: { createdAt: SORT_DESCENDING },
         take,
         select: { id: true, number: true, createdAt: true },
      }),
   ])

   const items: ActivityItem[] = [
      ...orders.map((order) => {
         const formatOrderOrderId = () => {
            const formatted = `order-${order.id}` as const
            return formatted
         }
         return {
            id: formatOrderOrderId(),
            kind: ORDER,
            reference: String(order.number),
            at: order.createdAt,
         }
      }),
      ...users.map((user) => {
         const formatCustomerUserId = () => {
            const formatted = `customer-${user.id}` as const
            return formatted
         }
         return {
            id: formatCustomerUserId(),
            kind: CUSTOMER,
            reference: user.name ?? user.email ?? user.phone ?? '',
            at: user.createdAt,
         }
      }),
      ...failedPayments.map((payment) => {
         const formatPaymentPaymentId = () => {
            const formatted = `payment-${payment.id}` as const
            return formatted
         }
         return {
            id: formatPaymentPaymentId(),
            kind: FAILED_PAYMENT,
            reference: String(payment.number),
            at: payment.createdAt,
         }
      }),
   ]

   return items
      .toSorted((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, take)
}

export interface StoreCounters {
   products: number
   inStockProducts: number
   categories: number
   brands: number
   banners: number
}

export const getStoreCounters = async (): Promise<StoreCounters> => {
   const [products, inStockProducts, categories, brands, banners] =
      await Promise.all([
         prisma.product.count(),
         prisma.product.count({
            where: { status: PUBLISHED, isAvailable: true, stock: { gt: 0 } },
         }),
         prisma.category.count(),
         prisma.brand.count(),
         prisma.banner.count(),
      ])

   return { products, inStockProducts, categories, brands, banners }
}

export interface SetupStatus {
   hasProducts: boolean
   hasOrders: boolean
   hasShippingMethod: boolean
   hasPaymentProvider: boolean
}

/** Powers the «فروشگاه تازه» setup-checklist empty state. */
export const getSetupStatus = async (): Promise<SetupStatus> => {
   const [products, orders, shippingMethods, paymentProviders] =
      await Promise.all([
         prisma.product.count(),
         prisma.order.count(),
         prisma.shippingMethod.count({ where: { isActive: true } }),
         prisma.paymentProvider.count({ where: { isActive: true } }),
      ])

   return {
      hasProducts: products > 0,
      hasOrders: orders > 0,
      hasShippingMethod: shippingMethods > 0,
      hasPaymentProvider: paymentProviders > 0,
   }
}
