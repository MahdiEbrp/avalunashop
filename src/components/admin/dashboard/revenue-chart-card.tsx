import type { RevenueOverview } from '@/actions/get-admin-dashboard-overview'
import { DashboardCard } from '@/components/admin/dashboard/dashboard-card'
import {
   RevenueChart,
   type RevenueChartPoint,
} from '@/components/admin/dashboard/revenue-chart'
import { SectionError } from '@/components/admin/dashboard/section-error'
import type { DashboardRange } from '@/lib/dashboard-range'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Settled } from '@/lib/settle'
import { useTranslations } from 'next-intl'

const CONTRACT_HOUR = 'hour' as const
const MEDIUM_CHART_TICK_INTERVAL = 3
const DENSE_CHART_BUCKET_THRESHOLD = 14
const DENSE_CHART_TICK_INTERVAL = 4
const CONTRACT_SECTION = 'section' as const
const RETRY_TRANSLATION_KEY = 'retry' as const

/** «روند درآمد» card: the selected window plus a faint previous-period line. */
export const RevenueChartCard = ({
   result,
   bucketKind,
   bucketCount,
}: Readonly<{
   result: Settled<RevenueOverview>
   bucketKind: DashboardRange['bucketKind']
   bucketCount: number
}>) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminDashboard_chart)
   const tErrors = useTranslations(MESSAGE_NAMESPACE.adminDashboard_errors)

   const points: RevenueChartPoint[] = result.ok ? result.data.points : []
   let xAxisInterval = 0
   if (bucketKind === CONTRACT_HOUR) {
      xAxisInterval = MEDIUM_CHART_TICK_INTERVAL
   } else if (bucketCount > DENSE_CHART_BUCKET_THRESHOLD) {
      xAxisInterval = DENSE_CHART_TICK_INTERVAL
   }

   return (
      <DashboardCard title={t('title')} className="h-full">
         {result.ok ? (
            <RevenueChart
               points={points}
               currentLabel={t('currentPeriod')}
               previousLabel={t('previousPeriod')}
               emptyTitle={t('empty')}
               emptyDescription={t('emptyDesc')}
               xAxisInterval={xAxisInterval}
            />
         ) : (
            <SectionError
               title={tErrors(CONTRACT_SECTION)}
               retryLabel={tErrors(RETRY_TRANSLATION_KEY)}
            />
         )}
      </DashboardCard>
   )
}
