/**
 * Data layer for the redesigned admin dashboard. Every export is a small,
 * independent query bundle so sections can fail in isolation (see
 * `src/lib/settle.ts`) — no function here throws on its own.
 */
import { type DashboardRange, bucketIndexFor } from '@/lib/dashboard-range'
import prisma from '@/lib/prisma'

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
   const [currentPaid, previousPaid] = await Promise.all([
      prisma.order.findMany({
         where: {
            isPaid: true,
            createdAt: { gte: range.from, lt: range.to },
         },
         select: { createdAt: true, payable: true },
      }),
      prisma.order.findMany({
         where: {
            isPaid: true,
            createdAt: { gte: range.previousFrom, lt: range.previousTo },
         },
         select: { createdAt: true, payable: true },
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
      points[clamp(bucketIndexFor(range, order.createdAt))].current += Number(
         order.payable
      )
   }
   for (const order of previousPaid) {
      points[
         clamp(bucketIndexFor(range, order.createdAt, range.previousFrom))
      ].previous += Number(order.payable)
   }

   const currentTotal = currentPaid.reduce(
      (sum, order) => Number(sum) + Number(order.payable),
      0
   )
   const previousTotal = previousPaid.reduce(
      (sum, order) => Number(sum) + Number(order.payable),
      0
   )

   return {
      points,
      currentTotal,
      previousTotal,
      currentOrders: currentPaid.length,
      previousOrders: previousPaid.length,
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
   const previousWindow = { gte: range.previousFrom, lt: range.previousTo }

   const [
      revenueCurrent,
      revenuePrevious,
      paidOrdersCurrent,
      paidOrdersPrevious,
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
      prisma.order.count({
         where: { isPaid: true, createdAt: currentWindow },
      }),
      prisma.order.count({
         where: { isPaid: true, createdAt: previousWindow },
      }),
      prisma.payment.count({
         where: { isSuccessful: true, createdAt: currentWindow },
      }),
      prisma.payment.count({
         where: { isSuccessful: true, createdAt: previousWindow },
      }),
      prisma.user.count({ where: { createdAt: currentWindow } }),
      prisma.user.count({ where: { createdAt: previousWindow } }),
   ])

   const revenueCurrentValue = revenueCurrent._sum.payable ?? 0
   const revenuePreviousValue = revenuePrevious._sum.payable ?? 0

   return {
      revenue: {
         value: revenueCurrentValue,
         deltaPct: monthDelta(revenueCurrentValue, revenuePreviousValue),
      },
      paidOrders: {
         value: paidOrdersCurrent,
         deltaPct: monthDelta(paidOrdersCurrent, paidOrdersPrevious),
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

   const [
      pendingProcessing,
      delayedShipments,
      failedPayments,
      lowStockProducts,
   ] = await Promise.all([
      prisma.order.count({
         where: { status: PROCESSING, createdAt: { gte: delayedBefore } },
      }),
      prisma.order.count({
         where: { status: PROCESSING, createdAt: { lt: delayedBefore } },
      }),
      prisma.payment.count({
         where: {
            status: { in: [FAILED, DENIED] },
            createdAt: { gte: failedSince },
         },
      }),
      prisma.product.count({
         where: { isAvailable: true, stock: { lte: LOW_STOCK_THRESHOLD } },
      }),
   ])

   return {
      pendingProcessing,
      delayedShipments,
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
         where: { createdAt: inRange },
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
            where: { isAvailable: true, stock: { gt: 0 } },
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
