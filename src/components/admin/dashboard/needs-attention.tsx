import type { AttentionCounts } from '@/actions/get-admin-dashboard-overview'
import { SectionError } from '@/components/admin/dashboard/section-error'
import { toFaDigits } from '@/lib/dashboard-range'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Settled } from '@/lib/settle'
import {
   CheckCircle2,
   CircleAlert,
   Hourglass,
   type LucideIcon,
   Package,
   Truck,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

const CONTRACT_SECTION = 'section' as const
const RETRY_TRANSLATION_KEY = 'retry' as const
const CONTRACT_PENDING = 'pending' as const
const ROUTE_ADMIN_ORDERS_PATH = '/admin/orders' as const
const CONTRACT_DELAYED = 'delayed' as const
const CONTRACT_FAILED_PAYMENTS = 'failed-payments' as const
const ROUTE_ADMIN_PAYMENTS_PATH = '/admin/payments' as const
const CONTRACT_LOW_STOCK = 'low-stock' as const
const ROUTE_ADMIN_PRODUCTS_PATH = '/admin/products' as const

interface AttentionChip {
   key: string
   count: number
   label: string
   href: string
   icon: LucideIcon
}

/**
 * The one thing a calm dashboard should shout: what needs the admin's
 * attention right now. Only chips with something in them render; otherwise a
 * quiet «all clear» line.
 */
export const NeedsAttention = ({
   result,
}: Readonly<{ result: Settled<AttentionCounts> }>) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminDashboard_attention)
   const tErrors = useTranslations(MESSAGE_NAMESPACE.adminDashboard_errors)

   if (!result.ok) {
      return (
         <div className="rounded-md border border-border bg-card px-4 py-2.5">
            <SectionError
               title={tErrors(CONTRACT_SECTION)}
               retryLabel={tErrors(RETRY_TRANSLATION_KEY)}
            />
         </div>
      )
   }

   const counts = result.data
   const chips: AttentionChip[] = [
      {
         key: CONTRACT_PENDING,
         count: counts.pendingProcessing,
         label: t('pendingProcessing'),
         href: ROUTE_ADMIN_ORDERS_PATH,
         icon: Hourglass,
      },
      {
         key: CONTRACT_DELAYED,
         count: counts.delayedShipments,
         label: t('delayedShipments'),
         href: ROUTE_ADMIN_ORDERS_PATH,
         icon: Truck,
      },
      {
         key: CONTRACT_FAILED_PAYMENTS,
         count: counts.failedPayments,
         label: t('failedPayments'),
         href: ROUTE_ADMIN_PAYMENTS_PATH,
         icon: CircleAlert,
      },
      {
         key: CONTRACT_LOW_STOCK,
         count: counts.lowStockProducts,
         label: t('lowStock'),
         href: ROUTE_ADMIN_PRODUCTS_PATH,
         icon: Package,
      },
   ].filter((chip) => chip.count > 0)

   return (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card px-4 py-2.5">
         <span className="text-xs font-semibold text-muted-foreground">
            {t('title')}
         </span>
         {chips.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
               <CheckCircle2
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden
               />
               {t('allClear')}
            </span>
         ) : (
            chips.map(({ key, count, label, href, icon: Icon }) => (
               <Link
                  key={key}
                  href={href}
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-border px-3 text-xs text-muted-foreground transition-all duration-150 hover:border-foreground/30 hover:text-foreground"
               >
                  <Icon className="h-4 w-4" aria-hidden />
                  <span className="font-semibold tabular-nums text-foreground">
                     {toFaDigits(count)}
                  </span>
                  {label}
               </Link>
            ))
         )}
      </div>
   )
}
