'use client'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import {
   Table,
   TableBody,
   TableCell,
   TableHead,
   TableHeader,
   TableRow,
} from '@/components/admin/ui/table'
import type { TicketPriority, TicketStatus } from '@/generated/prisma/client'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import {
   ChevronLeftIcon,
   MessageSquareIcon,
   SearchXIcon,
   ShoppingBagIcon,
} from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Link from 'next/link'

const SHORT = 'short' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const EMPTY_VALUE_MARKER = '—' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_tickets_components_table' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface TicketRow {
   id: string
   number: number
   subject: string
   status: TicketStatus
   priority: TicketPriority
   lastMessageAt: Date
   createdAt: Date
   customer: { name: string | null; email: string | null; phone: string | null }
   order: { number: number } | null
   _count: { messages: number }
}

/*
 * `as const satisfies Record<Status, …>` is the shape that satisfies both
 * readers: `satisfies` proves every status has an entry, and `as const` keeps
 * the values as literal types — which is what `t()` needs, since it only
 * accepts keys that exist in the catalogue. The map has exactly the enum's
 * keys, so `STATUS_KEYS[ticket.status]` type-checks without an assertion.
 */
const STATUS_KEYS = {
   OPEN: 'statusOPEN',
   PENDING: 'statusPENDING',
   RESOLVED: 'statusRESOLVED',
   CLOSED: 'statusCLOSED',
} as const satisfies Record<TicketStatus, string>

const STATUS_TONE = {
   OPEN: 'danger',
   PENDING: 'warning',
   RESOLVED: 'success',
   CLOSED: 'neutral',
} as const satisfies Record<
   TicketStatus,
   'danger' | 'warning' | 'success' | 'neutral'
>

const PRIORITY_KEYS = {
   LOW: 'priorityLOW',
   NORMAL: 'priorityNORMAL',
   HIGH: 'priorityHIGH',
   URGENT: 'priorityURGENT',
} as const satisfies Record<TicketPriority, string>

const PRIORITY_TONE = {
   LOW: 'neutral',
   NORMAL: 'info',
   HIGH: 'warning',
   URGENT: 'danger',
} as const satisfies Record<
   TicketPriority,
   'neutral' | 'info' | 'warning' | 'danger'
>

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
const dateFormat = new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE, {
   dateStyle: SHORT,
   timeZone: TEHRAN_TIME_ZONE,
})

function TicketStatusBadge({ ticket }: Readonly<{ ticket: TicketRow }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTickets)
   return (
      <Badge tone={STATUS_TONE[ticket.status]}>
         {t(STATUS_KEYS[ticket.status])}
      </Badge>
   )
}

function TicketPriorityBadge({ ticket }: Readonly<{ ticket: TicketRow }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTickets)
   return (
      <Badge
         tone={PRIORITY_TONE[ticket.priority]}
         className={cn(ticket.priority === 'LOW' && 'text-muted-foreground')}
      >
         {t(PRIORITY_KEYS[ticket.priority])}
      </Badge>
   )
}

function TicketOpen({ ticket }: Readonly<{ ticket: TicketRow }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTickets)
   const formatAdminTicketsLine128 = () => {
      const formatted = `/admin/tickets/${ticket.id}` as const
      return formatted
   }
   const formatTOpenTicketNfFormatTicketNumberLine129 = () => {
      const formatted =
         `${t('openTicket')} #${nf.format(ticket.number)}` as const
      return formatted
   }
   return (
      <Button
         asChild
         variant="ghost"
         size="icon"
         className="max-md:min-h-11 max-md:min-w-11"
      >
         <Link
            href={formatAdminTicketsLine128()}
            aria-label={formatTOpenTicketNfFormatTicketNumberLine129()}
         >
            <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
         </Link>
      </Button>
   )
}

export function TicketsTable({
   tickets,
   hasActiveFilters,
}: Readonly<{ tickets: TicketRow[]; hasActiveFilters: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTickets)

   if (tickets.length === 0) {
      return (
         <AdminEmptyState
            icon={hasActiveFilters ? SearchXIcon : MessageSquareIcon}
            title={hasActiveFilters ? t('emptyFiltered') : t('empty')}
            description={
               hasActiveFilters ? t('emptyFilteredHint') : t('emptyHint')
            }
            variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
            action={
               hasActiveFilters ? (
                  <Button asChild size="sm" variant="outline">
                     <Link href="/admin/tickets">{t('clearFilters')}</Link>
                  </Button>
               ) : undefined
            }
         />
      )
   }

   return (
      <div className="max-w-full min-w-0 overflow-hidden rounded-lg border border-border bg-card">
         <div className="hidden max-w-full min-w-0 md:block">
            <Table>
               <TableHeader>
                  <TableRow>
                     <TableHead className="w-16">{t('colNumber')}</TableHead>
                     <TableHead>{t('colSubject')}</TableHead>
                     <TableHead className="w-40">{t('colCustomer')}</TableHead>
                     <TableHead className="w-24">{t('colStatus')}</TableHead>
                     <TableHead className="w-24">{t('colPriority')}</TableHead>
                     <TableHead className="w-28">
                        {t('colLastMessage')}
                     </TableHead>
                     <TableHead className="sticky end-0 z-10 w-18 min-w-18 border-s border-border bg-secondary" />
                  </TableRow>
               </TableHeader>
               <TableBody>
                  {tickets.map((ticket) => {
                     const customerLabel =
                        ticket.customer.name ??
                        ticket.customer.email ??
                        ticket.customer.phone

                     const formatAdminTicketsLine193 = () => {
                        const formatted = `/admin/tickets/${ticket.id}` as const
                        return formatted
                     }
                     return (
                        <TableRow key={ticket.id} className="group">
                           <TableCell className="tabular-nums text-muted-foreground">
                              {runtimeT('textLine177')}
                              {nf.format(ticket.number)}
                           </TableCell>
                           <TableCell className="max-w-80">
                              <Link
                                 href={formatAdminTicketsLine193()}
                                 className="font-medium break-words hover:underline"
                              >
                                 {ticket.subject}
                              </Link>
                              <div className="mt-0.5 flex items-center gap-2 text-2xs text-muted-foreground">
                                 <span className="inline-flex items-center gap-1">
                                    <MessageSquareIcon
                                       className="h-3 w-3"
                                       aria-hidden="true"
                                    />
                                    {nf.format(ticket._count.messages)}
                                 </span>
                                 {ticket.order ? (
                                    <span className="inline-flex items-center gap-1">
                                       <ShoppingBagIcon
                                          className="h-3 w-3"
                                          aria-hidden="true"
                                       />
                                       {t('orderNumber', {
                                          number: nf.format(
                                             ticket.order.number
                                          ),
                                       })}
                                    </span>
                                 ) : null}
                              </div>
                           </TableCell>
                           <TableCell className="max-w-40 truncate text-xs">
                              {customerLabel ?? EMPTY_VALUE_MARKER}
                           </TableCell>
                           <TableCell>
                              <TicketStatusBadge ticket={ticket} />
                           </TableCell>
                           <TableCell>
                              <TicketPriorityBadge ticket={ticket} />
                           </TableCell>
                           <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                              <time
                                 dateTime={ticket.lastMessageAt.toISOString()}
                              >
                                 {dateFormat.format(ticket.lastMessageAt)}
                              </time>
                           </TableCell>
                           <TableCell className="sticky end-0 z-10 w-18 min-w-18 border-s border-border bg-card group-hover:bg-secondary/60">
                              <TicketOpen ticket={ticket} />
                           </TableCell>
                        </TableRow>
                     )
                  })}
               </TableBody>
            </Table>
         </div>
         <ul className="grid grid-cols-1 gap-2 p-2 md:hidden">
            {tickets.map((ticket) => {
               const formatAdminTicketsLine255 = () => {
                  const formatted = `/admin/tickets/${ticket.id}` as const
                  return formatted
               }
               return (
                  <li
                     key={ticket.id}
                     className="min-w-0 rounded-lg border border-border bg-card p-3"
                  >
                     <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                           <Link
                              href={formatAdminTicketsLine255()}
                              className="break-words font-semibold hover:underline"
                           >
                              {runtimeT('textLine177')}
                              {nf.format(ticket.number)}
                              {runtimeT('textLine247')}
                              {ticket.subject}
                           </Link>
                           <p className="break-all text-xs text-muted-foreground">
                              {ticket.customer.name ??
                                 ticket.customer.email ??
                                 ticket.customer.phone ??
                                 EMPTY_VALUE_MARKER}
                           </p>
                        </div>
                        <TicketOpen ticket={ticket} />
                     </div>
                     <div className="mt-2 flex flex-wrap gap-1">
                        <TicketStatusBadge ticket={ticket} />
                        <TicketPriorityBadge ticket={ticket} />
                     </div>
                     <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <time dateTime={ticket.lastMessageAt.toISOString()}>
                           {dateFormat.format(ticket.lastMessageAt)}
                        </time>
                        <span>
                           {nf.format(ticket._count.messages)}{' '}
                           {t('colLastMessage')}
                        </span>
                        {ticket.order ? (
                           <span>
                              {t('orderNumber', {
                                 number: nf.format(ticket.order.number),
                              })}
                           </span>
                        ) : null}
                     </div>
                  </li>
               )
            })}
         </ul>
      </div>
   )
}
