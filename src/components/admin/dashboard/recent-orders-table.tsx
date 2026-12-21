'use client'

import { toFaDigits } from '@/lib/dashboard-range'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn, formatter } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { formatDistanceToNow } from 'date-fns-jalali'
import { faIR } from 'date-fns-jalali/locale'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useRouter } from 'next/navigation'

const ENTER = 'Enter' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_admin_dashboard_recent_orders_table' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface RecentOrderRow {
   id: string
   number: number
   customerName: string | null
   payable: number
   status: string
   isPaid: boolean
   createdAt: Date
}

type OrderStatusKey =
   | 'PendingPayment'
   | 'Processing'
   | 'Shipped'
   | 'Delivered'
   | 'ReturnProcessing'
   | 'ReturnCompleted'
   | 'Cancelled'
   | 'RefundProcessing'
   | 'RefundCompleted'
   | 'Denied'

const KNOWN_STATUSES: ReadonlySet<string> = new Set([
   'PendingPayment',
   'Processing',
   'Shipped',
   'Delivered',
   'ReturnProcessing',
   'ReturnCompleted',
   'Cancelled',
   'RefundProcessing',
   'RefundCompleted',
   'Denied',
])

const isOrderStatusKey = (value: string): value is OrderStatusKey =>
   KNOWN_STATUSES.has(value)

/** Last-five-orders table; every row is a click target for the order page. */
export const RecentOrdersTable = ({
   orders,
}: Readonly<{ orders: RecentOrderRow[] }>) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminDashboard_orders)
   const tStatus = useTranslations(
      MESSAGE_NAMESPACE.adminDashboard_orderStatuses
   )
   const router = useRouter()

   return (
      <div className="overflow-x-auto">
         <table className="w-full text-sm">
            <thead>
               <tr className="text-xs text-muted-foreground">
                  <th className="border-b border-border px-2 py-2 text-start font-medium">
                     {t('colOrder')}
                  </th>
                  <th className="border-b border-border px-2 py-2 text-start font-medium">
                     {t('colCustomer')}
                  </th>
                  <th className="border-b border-border px-2 py-2 text-start font-medium">
                     {t('colAmount')}
                  </th>
                  <th className="border-b border-border px-2 py-2 text-start font-medium">
                     {t('colStatus')}
                  </th>
                  <th className="border-b border-border px-2 py-2 text-start font-medium">
                     {t('colTime')}
                  </th>
               </tr>
            </thead>
            <tbody>
               {orders.map((order) => (
                  <tr
                     key={order.id}
                     tabIndex={0}
                     role="link"
                     aria-label={t('openOrder', {
                        number: toFaDigits(order.number),
                     })}
                     onClick={() => {
                        const formatAdminOrdersLine99 =
                           `/admin/orders/${order.id}` as const
                        router.push(formatAdminOrdersLine99)
                     }}
                     onKeyDown={(event) => {
                        if (event.key === ENTER || event.key === ' ') {
                           event.preventDefault()
                           const formatAdminOrdersLine104 =
                              `/admin/orders/${order.id}` as const
                           router.push(formatAdminOrdersLine104)
                        }
                     }}
                     className="cursor-pointer transition-colors duration-150 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                  >
                     <td className="border-b border-border/60 px-2 py-2.5 font-semibold tabular-nums">
                        {runtimeT('textLine100')}
                        {toFaDigits(order.number)}
                     </td>
                     <td className="max-w-36 truncate border-b border-border/60 px-2 py-2.5">
                        {order.customerName ?? t('unknownCustomer')}
                     </td>
                     <td className="whitespace-nowrap border-b border-border/60 px-2 py-2.5 tabular-nums">
                        {formatter.format(order.payable)}
                     </td>
                     <td className="border-b border-border/60 px-2 py-2.5">
                        <span
                           className={cn(
                              'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                              'bg-muted text-muted-foreground'
                           )}
                        >
                           {isOrderStatusKey(order.status)
                              ? tStatus(order.status)
                              : order.status}
                        </span>
                     </td>
                     <td className="whitespace-nowrap border-b border-border/60 px-2 py-2.5 text-xs text-muted-foreground">
                        {formatDistanceToNow(order.createdAt, {
                           addSuffix: true,
                           locale: faIR,
                        })}
                     </td>
                  </tr>
               ))}
            </tbody>
         </table>
      </div>
   )
}
