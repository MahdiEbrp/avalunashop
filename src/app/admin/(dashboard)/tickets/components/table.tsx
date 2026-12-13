'use client'

import { Badge } from '@/components/admin/ui/badge'
import {
   Table,
   TableBody,
   TableCell,
   TableHead,
   TableHeader,
   TableRow,
} from '@/components/admin/ui/table'
import type { TicketPriority, TicketStatus } from '@/generated/prisma/client'
import { cn } from '@/lib/utils'
import { ChevronLeftIcon, MessageSquareIcon, ShoppingBagIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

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

/* Keys rather than a mapped record: see `ticket-status-badge.tsx` — a literal
   map indexed by an open union is what stops the two lining up. */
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
} as const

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
} as const

const nf = new Intl.NumberFormat('fa-IR')
const dateFormat = new Intl.DateTimeFormat('fa-IR', {
   dateStyle: 'short',
})

export function TicketsTable({
   tickets,
   hasActiveFilters,
}: Readonly<{ tickets: TicketRow[]; hasActiveFilters: boolean }>) {
   const t = useTranslations('adminTickets')

   if (tickets.length === 0) {
      return (
         <div className="rounded-lg border border-dashed border-border bg-card/40 px-6 py-14 text-center">
            <MessageSquareIcon
               className="mx-auto h-8 w-8 text-muted-foreground/60"
               aria-hidden="true"
            />
            <p className="mt-3 text-sm font-medium">
               {hasActiveFilters ? t('emptyFiltered') : t('empty')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
               {hasActiveFilters ? t('emptyFilteredHint') : t('emptyHint')}
            </p>
         </div>
      )
   }

   return (
      <div className="overflow-hidden rounded-lg border border-border bg-card">
         <Table>
            <TableHeader>
               <TableRow>
                  <TableHead className="w-16">{t('colNumber')}</TableHead>
                  <TableHead>{t('colSubject')}</TableHead>
                  <TableHead className="w-40">{t('colCustomer')}</TableHead>
                  <TableHead className="w-24">{t('colStatus')}</TableHead>
                  <TableHead className="w-24">{t('colPriority')}</TableHead>
                  <TableHead className="w-28">{t('colLastMessage')}</TableHead>
                  <TableHead className="w-12" />
               </TableRow>
            </TableHeader>
            <TableBody>
               {tickets.map((ticket) => {
                  const customerLabel =
                     ticket.customer.name ?? ticket.customer.email ?? ticket.customer.phone

                  return (
                     <TableRow key={ticket.id}>
                        <TableCell className="tabular-nums text-muted-foreground">
                           #{nf.format(ticket.number)}
                        </TableCell>
                        <TableCell>
                           <Link
                              href={`/admin/tickets/${ticket.id}`}
                              className="font-medium hover:underline"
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
                                       number: nf.format(ticket.order.number),
                                    })}
                                 </span>
                              ) : null}
                           </div>
                        </TableCell>
                        <TableCell className="truncate text-xs">
                           {customerLabel ?? '—'}
                        </TableCell>
                        <TableCell>
                           <Badge
                              tone={
                                 STATUS_TONE[ticket.status as keyof typeof STATUS_TONE]
                              }
                           >
                              {t(STATUS_KEYS[ticket.status as keyof typeof STATUS_KEYS])}
                           </Badge>
                        </TableCell>
                        <TableCell>
                           <Badge
                              tone={
                                 PRIORITY_TONE[
                                    ticket.priority as keyof typeof PRIORITY_TONE
                                 ]
                              }
                              className={cn(
                                 ticket.priority === 'LOW' &&
                                    'text-muted-foreground'
                              )}
                           >
                              {t(
                                 PRIORITY_KEYS[
                                    ticket.priority as keyof typeof PRIORITY_KEYS
                                 ]
                              )}
                           </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                           <time dateTime={ticket.lastMessageAt.toISOString()}>
                              {dateFormat.format(ticket.lastMessageAt)}
                           </time>
                        </TableCell>
                        <TableCell>
                           <Link
                              href={`/admin/tickets/${ticket.id}`}
                              aria-label={t('openTicket')}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                           >
                              <ChevronLeftIcon
                                 className="h-4 w-4"
                                 aria-hidden="true"
                              />
                           </Link>
                        </TableCell>
                     </TableRow>
                  )
               })}
            </TableBody>
         </Table>
      </div>
   )
}
