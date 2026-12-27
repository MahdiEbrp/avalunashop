'use client'

import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Button } from '@/components/admin/ui/button'
import {
   StatusBadge,
   orderStatusTone,
} from '@/components/admin/ui/status-badge'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import {
   CheckIcon,
   EyeIcon,
   SearchXIcon,
   ShoppingCartIcon,
   XIcon,
} from 'lucide-react'
import { createTranslator } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_ORDERS = 'adminOrders' as const
const STATUS_PAID = 'statusPaid' as const
const STATUS_PENDING = 'statusPending' as const
const STATUS_PROCESSING = 'statusProcessing' as const
const STATUS_SHIPPED = 'statusShipped' as const
const STATUS_DELIVERED = 'statusDelivered' as const
const STATUS_RETURN_PROCESSING = 'statusReturnProcessing' as const
const STATUS_RETURN_COMPLETED = 'statusReturnCompleted' as const
const STATUS_CANCELLED = 'statusCancelled' as const
const STATUS_REFUND_PROCESSING = 'statusRefundProcessing' as const
const STATUS_REFUND_COMPLETED = 'statusRefundCompleted' as const
const STATUS_DENIED = 'statusDenied' as const
const VIEW_ACTION = 'viewAction' as const
const ORDERS_EMPTY_TITLE = 'ordersEmptyTitle' as const
const ORDERS_FRESH_TITLE = 'ordersFreshTitle' as const
const ORDERS_EMPTY_DESCRIPTION = 'ordersEmptyDescription' as const
const ORDERS_FRESH_DESCRIPTION = 'ordersFreshDescription' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const ORDERS_EMPTY_CLEAR = 'ordersEmptyClear' as const
const COL_NUMBER = 'colNumber' as const
const COL_DATE = 'colDate' as const
const COL_PAYABLE = 'colPayable' as const
const COL_PAID = 'colPaid' as const
const COL_STATUS = 'colStatus' as const
const COL_ACTIONS = 'colActions' as const

export interface OrderColumn {
   id: string
   isPaid: boolean
   paymentMethodName?: string | null
   shippingMethodName?: string | null
   customer?: string
   items?: {
      title: string
      image: string | null
      count: number
      variantTitle?: string | null
   }[]
   itemCount?: number
   /** The `OrderStatusEnum` value — what the order is actually doing. */
   status: string
   payable: string
   number: string
   date: string
   createdAt: string
}

const ordersT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_ORDERS,
})

interface OrderTableProps {
   data: OrderColumn[]
   /**
    * Distinguishes «store has no orders yet» from «filters matched nothing»
    * so the empty state can offer the right recovery.
    */
   hasActiveFilters?: boolean
}

function PaymentCell({
   isPaid,
   paymentMethodName,
}: Readonly<{ isPaid: boolean; paymentMethodName?: string | null }>) {
   /* پرداخت در محل names itself; gateway orders read paid/pending. */
   let label = ordersT(STATUS_PENDING)
   if (paymentMethodName) label = paymentMethodName
   else if (isPaid) label = ordersT(STATUS_PAID)
   return (
      <span
         className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-semibold',
            isPaid
               ? 'bg-success/10 text-success'
               : 'bg-warning-soft text-warning-foreground'
         )}
      >
         {isPaid && !paymentMethodName ? (
            <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
         ) : null}
         {!isPaid && !paymentMethodName ? (
            <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
         ) : null}
         <span className="text-2xs">{label}</span>
      </span>
   )
}

/**
 * The order's actual state, not just whether money arrived.
 *
 * The table used to show a paid/unpaid chip and nothing else, so a delivered
 * order and a cancelled one looked identical. `orderStatusTone` existed but no
 * screen called it — and it would have returned `neutral` for everything
 * anyway, because its keys were lowercase against a PascalCase enum.
 */
function StatusCell({ status }: Readonly<{ status: string }>) {
   const label = ORDER_STATUS_LABELS[status] ?? status

   return <StatusBadge status={orderStatusTone(status)}>{label}</StatusBadge>
}

const ORDER_STATUS_LABELS: Record<string, string> = {
   PendingPayment: ordersT(STATUS_PENDING),
   Processing: ordersT(STATUS_PROCESSING),
   Shipped: ordersT(STATUS_SHIPPED),
   Delivered: ordersT(STATUS_DELIVERED),
   ReturnProcessing: ordersT(STATUS_RETURN_PROCESSING),
   ReturnCompleted: ordersT(STATUS_RETURN_COMPLETED),
   Cancelled: ordersT(STATUS_CANCELLED),
   RefundProcessing: ordersT(STATUS_REFUND_PROCESSING),
   RefundCompleted: ordersT(STATUS_REFUND_COMPLETED),
   Denied: ordersT(STATUS_DENIED),
}

function ContentsPreview({ item }: Readonly<{ item: OrderColumn }>) {
   const items = item.items ?? []
   if (items.length === 0)
      return <span className="text-muted-foreground">—</span>
   const names = items
      .map((i) => (i.variantTitle ? `${i.title} (${i.variantTitle})` : i.title))
      .join('، ')
   return (
      <div className="flex min-w-0 items-center gap-2">
         <span className="flex shrink-0 -space-x-2 space-x-reverse">
            {items.slice(0, 3).map((i, index) =>
               i.image ? (
                  <span
                     key={index}
                     className="relative size-10 overflow-hidden rounded-xl bg-muted ring-2 ring-card"
                  >
                     <Image
                        src={i.image}
                        alt={i.title}
                        fill
                        sizes="40px"
                        className="object-cover"
                     />
                  </span>
               ) : (
                  <span
                     key={index}
                     className="flex size-10 items-center justify-center rounded-xl bg-muted ring-2 ring-card"
                  >
                     <ShoppingCartIcon
                        className="size-4 text-muted-foreground"
                        aria-hidden
                     />
                  </span>
               )
            )}
            {items.length > 3 ? (
               <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-2xs font-bold ring-2 ring-card">
                  +{new Intl.NumberFormat('fa-IR').format(items.length - 3)}
               </span>
            ) : null}
         </span>
         <span className="min-w-0">
            <span className="block max-w-56 truncate text-xs font-semibold">
               {names}
            </span>
            <span className="block text-2xs text-muted-foreground">
               {new Intl.NumberFormat('fa-IR').format(
                  item.itemCount ?? items.length
               )}{' '}
               کالا
               {item.shippingMethodName ? ` — ${item.shippingMethodName}` : ''}
            </span>
         </span>
      </div>
   )
}

function RowActions({ id }: Readonly<{ id: string }>) {
   const formatAdminOrdersId = () => {
      const formatted = `/admin/orders/${id}` as const
      return formatted
   }
   return (
      <Button
         size="icon"
         variant="ghost"
         className="text-muted-foreground hover:text-foreground"
         asChild
      >
         <Link
            href={formatAdminOrdersId()}
            aria-label={ordersT(VIEW_ACTION)}
            title={ordersT(VIEW_ACTION)}
         >
            <EyeIcon className="h-4 w-4" aria-hidden="true" />
         </Link>
      </Button>
   )
}

function AdminTableEmptyState({
   hasActiveFilters,
}: Readonly<{ hasActiveFilters: boolean }>) {
   return (
      <AdminEmptyState
         icon={hasActiveFilters ? SearchXIcon : ShoppingCartIcon}
         title={
            hasActiveFilters
               ? ordersT(ORDERS_EMPTY_TITLE)
               : ordersT(ORDERS_FRESH_TITLE)
         }
         description={
            hasActiveFilters
               ? ordersT(ORDERS_EMPTY_DESCRIPTION)
               : ordersT(ORDERS_FRESH_DESCRIPTION)
         }
         variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
         action={
            hasActiveFilters ? (
               <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/orders">
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {ordersT(ORDERS_EMPTY_CLEAR)}
                  </Link>
               </Button>
            ) : undefined
         }
      />
   )
}

export function OrderTable({
   data,
   hasActiveFilters = false,
}: Readonly<OrderTableProps>) {
   if (data.length === 0) {
      return <AdminTableEmptyState hasActiveFilters={hasActiveFilters} />
   }

   return (
      <>
         {/* Desktop / tablet table */}
         <div className="bg-card hidden max-w-full min-w-0 overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-220 text-sm">
               <thead className="bg-secondary/50">
                  <tr>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {ordersT(COL_NUMBER)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        محتویات سفارش
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        مشتری
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {ordersT(COL_DATE)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {ordersT(COL_PAYABLE)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {ordersT(COL_PAID)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {ordersT(COL_STATUS)}
                     </th>
                     <th
                        scope="col"
                        className="sticky end-0 z-10 w-20 min-w-20 border-s border-border bg-secondary px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {ordersT(COL_ACTIONS)}
                     </th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {data.map((item) => (
                     <tr
                        key={item.id}
                        className="group align-middle transition-colors hover:bg-muted/40"
                     >
                        <td className="px-3 py-2 font-semibold whitespace-nowrap tabular-nums">
                           {item.number}
                        </td>
                        <td className="max-w-72 px-3 py-2">
                           <ContentsPreview item={item} />
                        </td>
                        <td className="max-w-40 truncate px-3 py-2 font-medium">
                           {item.customer ?? '—'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums text-muted-foreground">
                           {item.date}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums font-semibold text-foreground">
                           {item.payable}
                        </td>
                        <td className="px-3 py-2">
                           <PaymentCell
                              isPaid={item.isPaid}
                              paymentMethodName={item.paymentMethodName}
                           />
                        </td>
                        <td className="px-3 py-2">
                           <StatusCell status={item.status} />
                        </td>
                        <td className="sticky end-0 z-10 w-20 min-w-20 border-s border-border bg-card group-hover:bg-secondary/60 px-3 py-2">
                           <RowActions id={item.id} />
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>

         {/* Mobile cards */}
         <ul className="grid grid-cols-1 gap-2 md:hidden">
            {data.map((item) => (
               <li
                  key={item.id}
                  className="flex min-w-0 items-start gap-3 rounded-lg border border-border bg-card p-3"
               >
                  <div className="min-w-0 flex-1">
                     <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold">
                           {item.number}
                        </span>
                        <span className="shrink-0 text-2xs whitespace-nowrap tabular-nums text-muted-foreground">
                           {item.date}
                        </span>
                     </div>
                     <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {item.customer ?? ''}
                     </p>
                     <div className="mt-2">
                        <ContentsPreview item={item} />
                     </div>
                     <div className="mt-2 flex flex-wrap items-end justify-between gap-2 border-t border-border/70 pt-2">
                        <span className="whitespace-nowrap tabular-nums text-sm font-semibold">
                           {item.payable}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                           <PaymentCell
                              isPaid={item.isPaid}
                              paymentMethodName={item.paymentMethodName}
                           />
                           <StatusCell status={item.status} />
                        </div>
                     </div>
                  </div>
                  <RowActions id={item.id} />
               </li>
            ))}
         </ul>
      </>
   )
}
