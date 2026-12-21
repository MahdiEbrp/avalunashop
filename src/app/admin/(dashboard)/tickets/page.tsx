import { MESSAGE_NAMESPACE, PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { PaginationBar } from '@/components/admin/shared/pagination-bar'
import { SegmentTabs } from '@/components/admin/shared/segment-tabs'
import prisma from '@/lib/prisma'
import {
   TICKETS_PAGE_SIZE,
   type TicketSearchParams,
   buildTicketWhere,
   parseTicketQuery,
   ticketsPageHrefTemplate,
   ticketsSizeHrefTemplate,
} from '@/lib/tickets'
import { InboxIcon, MessageSquareIcon, TicketIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { TicketFilters } from './components/filters'
import { TicketsTable } from './components/table'

export const dynamic = 'force-dynamic'

export default async function TicketsPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<TicketSearchParams> }>) {
   const params = (await searchParams) ?? {}
   const query = parseTicketQuery(params)
   const where = buildTicketWhere(query)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminTickets)
   const commonT = await getTranslations(MESSAGE_NAMESPACE.common)

   const [total, open, pending, resolved, closed, filtered, tickets] =
      await Promise.all([
         prisma.ticket.count(),
         prisma.ticket.count({ where: { status: 'OPEN' } }),
         prisma.ticket.count({ where: { status: 'PENDING' } }),
         prisma.ticket.count({ where: { status: 'RESOLVED' } }),
         prisma.ticket.count({ where: { status: 'CLOSED' } }),
         prisma.ticket.count({ where }),
         prisma.ticket.findMany({
            where,
            orderBy: [{ priority: 'desc' }, { lastMessageAt: 'desc' }],
            skip: (query.page - 1) * TICKETS_PAGE_SIZE,
            take: TICKETS_PAGE_SIZE,
            select: {
               id: true,
               number: true,
               subject: true,
               status: true,
               priority: true,
               lastMessageAt: true,
               createdAt: true,
               customer: { select: { name: true, email: true, phone: true } },
               order: { select: { number: true } },
               _count: { select: { messages: true } },
            },
         }),
      ])

   /* The two counters that actually mean something to an agent: "waiting on
      us" is the work queue, "waiting on them" is not. Both are already counted
      above — deriving them keeps the query count flat. */
   const waitingOnUs = open
   const waitingOnThem = pending

   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   const activeStatus = query.status ?? 'all'

   const tabs = [
      {
         id: 'all',
         label: t('tabAll'),
         count: nf.format(total),
         href: '/admin/tickets',
      },
      {
         id: 'OPEN',
         label: t('tabOpen'),
         count: nf.format(open),
         href: '/admin/tickets?status=OPEN',
         dot: 'danger' as const,
      },
      {
         id: 'PENDING',
         label: t('tabPending'),
         count: nf.format(pending),
         href: '/admin/tickets?status=PENDING',
         dot: 'warning' as const,
      },
      {
         id: 'RESOLVED',
         label: t('tabResolved'),
         count: nf.format(resolved),
         href: '/admin/tickets?status=RESOLVED',
         dot: 'success' as const,
      },
      {
         id: 'CLOSED',
         label: t('tabClosed'),
         count: nf.format(closed),
         href: '/admin/tickets?status=CLOSED',
      },
   ]

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle')}
            description={t('pageDescription')}
            actions={
               <ExportMenu
                  count={filtered}
                  endpoint="/api/admin/tickets/export"
                  filename="tickets.csv"
                  label={commonT('exportCount', { count: nf.format(filtered) })}
                  formats={['xlsx', 'csv-semicolon', 'csv']}
                  params={params}
               />
            }
         />

         <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-card p-4">
               <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <InboxIcon className="h-4 w-4" aria-hidden="true" />
                  {t('statsWaitingOnUs')}
               </div>
               <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {nf.format(waitingOnUs)}
               </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
               <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MessageSquareIcon className="h-4 w-4" aria-hidden="true" />
                  {t('statsWaitingOnThem')}
               </div>
               <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {nf.format(waitingOnThem)}
               </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
               <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <TicketIcon className="h-4 w-4" aria-hidden="true" />
                  {t('statsTotal')}
               </div>
               <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {nf.format(total)}
               </p>
            </div>
         </div>

         <SegmentTabs
            tabs={tabs}
            activeId={activeStatus}
            label={t('tabsLabel')}
         />

         <TicketFilters />

         <TicketsTable
            tickets={tickets}
            hasActiveFilters={Boolean(
               query.q || query.status || query.priority
            )}
         />

         <PaginationBar
            page={query.page}
            pageSize={TICKETS_PAGE_SIZE}
            total={filtered}
            hrefTemplate={ticketsPageHrefTemplate('/admin/tickets', params)}
            sizeTemplate={ticketsSizeHrefTemplate('/admin/tickets', params)}
         />
      </div>
   )
}
