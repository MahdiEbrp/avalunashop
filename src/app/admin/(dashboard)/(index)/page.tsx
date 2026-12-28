import {
   getDashboardKpis,
   getNeedsAttention,
   getRecentActivity,
   getRecentOrders,
   getRevenueOverview,
   getSetupStatus,
   getStoreCounters,
   getTopProducts,
} from '@/actions/get-admin-dashboard-overview'
import { KpiRow } from '@/components/admin/dashboard/kpis'
import { NeedsAttention } from '@/components/admin/dashboard/needs-attention'
import { RangeSelector } from '@/components/admin/dashboard/range-selector'
import { RecentActivity } from '@/components/admin/dashboard/recent-activity'
import { RecentOrders } from '@/components/admin/dashboard/recent-orders'
import { RevenueChartCard } from '@/components/admin/dashboard/revenue-chart-card'
import { SetupChecklist } from '@/components/admin/dashboard/setup-checklist'
import { StoreCounters } from '@/components/admin/dashboard/store-counters'
import { TopProducts } from '@/components/admin/dashboard/top-products'
import {
   greetingDateLabel,
   resolveDashboardRange,
   toIsoDate,
} from '@/lib/dashboard-range'
import { hasPermission } from '@/lib/permissions'
import { requireAdminPageActor } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { settle } from '@/lib/settle'
import { addTehranDays } from '@/lib/tehran-time'
import { getTranslations } from 'next-intl/server'

const DATE_CUSTOM_FORMAT = 'custom' as const
const ORDERS = 'orders' as const
const PRODUCTS = 'products' as const
const READ = 'read' as const
const DASHBOARD_PREVIEW_LIMIT = 5
const RANGE_THRESHOLD_6 = 6

export const dynamic = 'force-dynamic'

type DashboardRange = ReturnType<typeof resolveDashboardRange>

interface DashboardHeaderProps {
   greeting: string
   range: DashboardRange
   fromIso?: string
   toIso?: string
}

/* ۱) خوشامد + انتخاب بازه */
function DashboardHeader({
   greeting,
   range,
   fromIso,
   toIso,
}: Readonly<DashboardHeaderProps>) {
   return (
      <header className="flex flex-wrap items-center justify-between gap-3">
         <h1 className="text-2xl font-semibold tracking-normal">{greeting}</h1>
         <RangeSelector range={range.key} from={fromIso} to={toIso} />
      </header>
   )
}

interface FreshStoreWidgetsProps {
   attention: React.ComponentProps<typeof NeedsAttention>['result'] | null
   setup: React.ComponentProps<typeof SetupChecklist>['result']
   overview: React.ComponentProps<typeof RevenueChartCard>['result'] | null
   range: DashboardRange
}

/* فروشگاه تازه: چک‌لیست راه‌اندازی به‌جای صفرهای بی‌روح. Sales widgets
   arrive as `null` for staff without the orders section and are not rendered. */
function FreshStoreWidgets({
   attention,
   setup,
   overview,
   range,
}: Readonly<FreshStoreWidgetsProps>) {
   return (
      <>
         {attention ? <NeedsAttention result={attention} /> : null}
         <SetupChecklist result={setup} />
         {overview ? (
            <RevenueChartCard
               result={overview}
               bucketKind={range.bucketKind}
               bucketCount={range.buckets.length}
            />
         ) : null}
      </>
   )
}

interface DashboardWidgetsProps {
   attention: React.ComponentProps<typeof NeedsAttention>['result'] | null
   overview: React.ComponentProps<typeof RevenueChartCard>['result'] | null
   kpis: React.ComponentProps<typeof KpiRow>['kpisResult'] | null
   recentOrders: React.ComponentProps<typeof RecentOrders>['result'] | null
   topProducts: React.ComponentProps<typeof TopProducts>['result'] | null
   activity: React.ComponentProps<typeof RecentActivity>['result'] | null
   counters: React.ComponentProps<typeof StoreCounters>['result'] | null
   range: DashboardRange
}

/* A widget whose section the actor cannot read arrives as `null` (it was
   never fetched) and is simply absent from the page. */
function DashboardWidgets({
   attention,
   overview,
   kpis,
   recentOrders,
   topProducts,
   activity,
   counters,
   range,
}: Readonly<DashboardWidgetsProps>) {
   return (
      <>
         {/* ۲) نیازمند توجه */}
         {attention ? <NeedsAttention result={attention} /> : null}

         {/* ۳) ردیف شاخص‌های کلیدی */}
         {overview && kpis ? (
            <KpiRow revenueResult={overview} kpisResult={kpis} />
         ) : null}

         {/* ۴) نمودار اصلی درآمد */}
         {overview ? (
            <RevenueChartCard
               result={overview}
               bucketKind={range.bucketKind}
               bucketCount={range.buckets.length}
            />
         ) : null}

         {/* ۵) سفارش‌های اخیر + پرفروش‌ترین‌ها */}
         {recentOrders || topProducts ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
               {recentOrders ? <RecentOrders result={recentOrders} /> : null}
               {topProducts ? <TopProducts result={topProducts} /> : null}
            </div>
         ) : null}

         {/* ۶) فعالیت اخیر (اختیاری، در پایین صفحه) */}
         {activity ? <RecentActivity result={activity} /> : null}

         {/* موجودی فروشگاه به‌عنوان نوار پایینی */}
         {counters ? <StoreCounters result={counters} /> : null}
      </>
   )
}

interface DashboardPageProps {
   searchParams?: Promise<{
      range?: string
      from?: string
      to?: string
   }>
}

export default async function DashboardPage({
   searchParams,
}: Readonly<DashboardPageProps>) {
   /* Every live staff role may open the dashboard home, but its widgets are
      section data: revenue, orders and customers belong to `orders`, the
      catalogue counters to `products`. A section the actor cannot read is
      not fetched at all — hiding a card after querying would still ship its
      numbers in the render payload. */
   const actor = await requireAdminPageActor()
   const canSeeSales = hasPermission(actor.roles, ORDERS, READ)
   const canSeeCatalog = hasPermission(actor.roles, PRODUCTS, READ)

   const params = (await searchParams) ?? {}
   const range = resolveDashboardRange(params)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminDashboard)
   const greeting = t('greeting', { date: greetingDateLabel() })

   /* Every query is settled independently: one broken query surfaces as an
      inline card error, never as a broken page. */
   const setup = await settle(getSetupStatus())
   const isFreshStore = setup.ok && !setup.data.hasProducts

   const fromIso =
      range.key === DATE_CUSTOM_FORMAT ? toIsoDate(range.from) : undefined
   const toIso =
      range.key === DATE_CUSTOM_FORMAT
         ? toIsoDate(addTehranDays(range.to, -1))
         : undefined

   const attention = canSeeSales ? await settle(getNeedsAttention()) : null

   if (isFreshStore) {
      const overview = canSeeSales
         ? await settle(getRevenueOverview(range))
         : null

      return (
         <div className="flex-col">
            <div className="flex-1 space-y-5 pb-12">
               <DashboardHeader
                  greeting={greeting}
                  range={range}
                  fromIso={fromIso}
                  toIso={toIso}
               />
               <FreshStoreWidgets
                  attention={attention}
                  setup={setup}
                  overview={overview}
                  range={range}
               />
            </div>
         </div>
      )
   }

   const [overview, kpis, recentOrders, topProducts, activity, counters] =
      await Promise.all([
         canSeeSales ? settle(getRevenueOverview(range)) : null,
         canSeeSales ? settle(getDashboardKpis(range)) : null,
         canSeeSales ? settle(getRecentOrders(DASHBOARD_PREVIEW_LIMIT)) : null,
         canSeeSales || canSeeCatalog
            ? settle(getTopProducts(range, DASHBOARD_PREVIEW_LIMIT))
            : null,
         canSeeSales
            ? settle(getRecentActivity(range, RANGE_THRESHOLD_6))
            : null,
         canSeeCatalog ? settle(getStoreCounters()) : null,
      ])

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <DashboardHeader
               greeting={greeting}
               range={range}
               fromIso={fromIso}
               toIso={toIso}
            />
            <DashboardWidgets
               attention={attention}
               overview={overview}
               kpis={kpis}
               recentOrders={recentOrders}
               topProducts={topProducts}
               activity={activity}
               counters={counters}
               range={range}
            />
         </div>
      </div>
   )
}
