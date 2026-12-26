'use client'

import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Button } from '@/components/admin/ui/button'
import {
   StatusBadge,
   paymentStatusTone,
} from '@/components/admin/ui/status-badge'
import messages from '@/message/fa.json'
import { CreditCardIcon, EyeIcon, SearchXIcon, XIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_PAYMENTS = 'adminPayments' as const
const STATUS_PAID = 'statusPaid' as const
const STATUS_PROCESSING = 'statusProcessing' as const
const STATUS_FAILED = 'statusFailed' as const
const STATUS_DENIED = 'statusDenied' as const
const VIEW_ACTION = 'viewAction' as const
const PAYMENTS_EMPTY_TITLE = 'paymentsEmptyTitle' as const
const PAYMENTS_FRESH_TITLE = 'paymentsFreshTitle' as const
const PAYMENTS_EMPTY_DESCRIPTION = 'paymentsEmptyDescription' as const
const PAYMENTS_FRESH_DESCRIPTION = 'paymentsFreshDescription' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const PAYMENTS_EMPTY_CLEAR = 'paymentsEmptyClear' as const
const COL_NUMBER = 'colNumber' as const
const COL_DATE = 'colDate' as const
const COL_AMOUNT = 'colAmount' as const
const COL_STATUS = 'colStatus' as const
const COL_ACTIONS = 'colActions' as const

export type PaymentStatus = 'Processing' | 'Paid' | 'Failed' | 'Denied'

export interface PaymentColumn {
   id: string
   payable: string
   number: string
   date: string
   status: PaymentStatus | (string & {})
}

const paymentsT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_PAYMENTS,
})

interface PaymentTableProps {
   data: PaymentColumn[]
   /**
    * Distinguishes «store has no payments yet» from «filters matched nothing»
    * so the empty state can offer the right recovery.
    */
   hasActiveFilters?: boolean
}

const STATUS_LABELS: Record<string, string> = {
   Paid: paymentsT(STATUS_PAID),
   Processing: paymentsT(STATUS_PROCESSING),
   Failed: paymentsT(STATUS_FAILED),
   Denied: paymentsT(STATUS_DENIED),
}

/**
 * The shared badge, not a local chip with its own palette.
 *
 * The hand-rolled version gave «Denied» the same red as «Failed» and drew an ✗
 * next to anything that was not «Paid» — including a payment that was simply
 * still processing. The tones now come from one map, so a status means the same
 * thing on this table, the orders table and the dashboard.
 */
function StatusCell({ status }: Readonly<{ status: string }>) {
   const label = STATUS_LABELS[status] ?? status

   return <StatusBadge status={paymentStatusTone(status)}>{label}</StatusBadge>
}

function RowActions({ id }: Readonly<{ id: string }>) {
   const formatAdminPaymentsId = () => {
      const formatted = `/admin/payments/${id}` as const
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
            href={formatAdminPaymentsId()}
            aria-label={paymentsT(VIEW_ACTION)}
            title={paymentsT(VIEW_ACTION)}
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
         icon={hasActiveFilters ? SearchXIcon : CreditCardIcon}
         title={
            hasActiveFilters
               ? paymentsT(PAYMENTS_EMPTY_TITLE)
               : paymentsT(PAYMENTS_FRESH_TITLE)
         }
         description={
            hasActiveFilters
               ? paymentsT(PAYMENTS_EMPTY_DESCRIPTION)
               : paymentsT(PAYMENTS_FRESH_DESCRIPTION)
         }
         variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
         action={
            hasActiveFilters ? (
               <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/payments">
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {paymentsT(PAYMENTS_EMPTY_CLEAR)}
                  </Link>
               </Button>
            ) : undefined
         }
      />
   )
}

export function PaymentTable({
   data,
   hasActiveFilters = false,
}: Readonly<PaymentTableProps>) {
   if (data.length === 0) {
      return <AdminTableEmptyState hasActiveFilters={hasActiveFilters} />
   }

   return (
      <>
         {/* Desktop / tablet table */}
         <div className="bg-card hidden max-w-full min-w-0 overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-160 text-sm">
               <thead className="bg-secondary/50">
                  <tr>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {paymentsT(COL_NUMBER)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {paymentsT(COL_DATE)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {paymentsT(COL_AMOUNT)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {paymentsT(COL_STATUS)}
                     </th>
                     <th
                        scope="col"
                        className="sticky end-0 z-10 w-20 min-w-20 border-s border-border bg-secondary px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {paymentsT(COL_ACTIONS)}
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
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums text-muted-foreground">
                           {item.date}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums font-semibold text-foreground">
                           {item.payable}
                        </td>
                        <td className="px-3 py-2">
                           <StatusCell status={item.status} />
                        </td>
                        <td className="sticky end-0 z-10 w-20 min-w-20 border-s border-border bg-card group-hover:bg-secondary px-3 py-2">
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
                     <div className="mt-2 flex flex-wrap items-end justify-between gap-2 border-t border-border/70 pt-2">
                        <span className="whitespace-nowrap tabular-nums text-sm font-semibold">
                           {item.payable}
                        </span>
                        <StatusCell status={item.status} />
                     </div>
                  </div>
                  <RowActions id={item.id} />
               </li>
            ))}
         </ul>
      </>
   )
}
