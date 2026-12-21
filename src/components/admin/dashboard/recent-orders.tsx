import type { RecentOrder } from '@/actions/get-admin-dashboard-overview'
import { DashboardCard } from '@/components/admin/dashboard/dashboard-card'
import { RecentOrdersTable } from '@/components/admin/dashboard/recent-orders-table'
import { SectionError } from '@/components/admin/dashboard/section-error'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Settled } from '@/lib/settle'
import { Receipt } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

const CONTRACT_SECTION = 'section' as const
const RETRY_TRANSLATION_KEY = 'retry' as const
const ROUTE_ADMIN_ORDERS_PATH = '/admin/orders' as const

/** «سفارش‌های اخیر»: the five latest orders; each row opens the order. */
export const RecentOrders = ({
   result,
}: Readonly<{ result: Settled<RecentOrder[]> }>) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminDashboard_orders)
   const tErrors = useTranslations(MESSAGE_NAMESPACE.adminDashboard_errors)

   let body: ReactNode
   if (!result.ok) {
      body = (
         <SectionError
            title={tErrors(CONTRACT_SECTION)}
            retryLabel={tErrors(RETRY_TRANSLATION_KEY)}
         />
      )
   } else if (result.data.length === 0) {
      body = (
         <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <Receipt className="h-7 w-7 text-muted-foreground/50" aria-hidden />
            <p className="text-sm font-semibold">{t('empty')}</p>
            <p className="max-w-64 text-xs leading-6 text-muted-foreground">
               {t('emptyDesc')}
            </p>
         </div>
      )
   } else {
      body = <RecentOrdersTable orders={result.data} />
   }

   return (
      <DashboardCard
         title={t('title')}
         viewAll={{ label: t('viewAll'), href: ROUTE_ADMIN_ORDERS_PATH }}
         className="lg:col-span-3"
      >
         {body}
      </DashboardCard>
   )
}
