import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { PaginationBar } from '@/components/admin/shared/pagination-bar'
import { SegmentTabs } from '@/components/admin/shared/segment-tabs'
import { clampPage } from '@/lib/admin/list-query'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   STAFF_TICKET_ORDER,
   type TicketSearchParams,
   buildTicketWhere,
   parseTicketQuery,
   ticketsPageHrefTemplate,
   ticketsSizeHrefTemplate,
   ticketsTabHref,
} from '@/lib/tickets'
import { InboxIcon, MessageSquareIcon, TicketIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { TicketFilters } from './components/filters'
import { TicketsTable } from './components/table'

const CONTRACT_TICKETS = 'tickets' as const

const CONTRACT_OPEN = 'OPEN' as const
const CONTRACT_PENDING = 'PENDING' as const
const CONTRACT_RESOLVED = 'RESOLVED' as const
const CONTRACT_CLOSED = 'CLOSED' as const
const CONTRACT_ALL = 'all' as const
const DATE_EXPORTCOUNT_FORMAT = 'exportCount' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const ROUTE_ADMIN_TICKETS_PATH = '/admin/tickets' as const

export const dynamic = 'force-dynamic'

export default async function TicketsPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<TicketSearchParams> }>) {
   await requireAdminPagePermission(CONTRACT_TICKETS)
   const params = (await searchParams) ?? {}
   const query = parseTicketQuery(params)
   const where = buildTicketWhere(query)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminTickets)
   const commonT = await getTranslations(MESSAGE_NAMESPACE.common)

   /* Count first, then clamp the page into range before querying rows. */
   const filtered = await prisma.ticket.count({ where })
   const page = clampPage(query.page, filtered, query.pageSize)
   const [total, open, pending, resolved, closed, tickets] = await Promise.all([
      prisma.ticket.count(),
      prisma.ticket.count({ where: { status: CONTRACT_OPEN } }),
      prisma.ticket.count({ where: { status: CONTRACT_PENDING } }),
      prisma.ticket.count({ where: { status: CONTRACT_RESOLVED } }),
      prisma.ticket.count({ where: { status: CONTRACT_CLOSED } }),
      prisma.ticket.findMany({
         where,
         /* Open before closed, then priority: a closed urgent ticket
               must not top the «all» queue above work still waiting. */
         orderBy: STAFF_TICKET_ORDER,
         skip: (page - 1) * query.pageSize,
         take: query.pageSize,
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
   const activeStatus = query.status ?? CONTRACT_ALL

   const tabs = [
      {
         id: 'all',
         label: t('tabAll'),
         count: nf.format(total),
         href: ticketsTabHref(params),
      },
      {
         id: 'OPEN',
         label: t('tabOpen'),
         count: nf.format(open),
         href: ticketsTabHref(params, CONTRACT_OPEN),
         dot: 'danger' as const,
      },
      {
         id: 'PENDING',
         label: t('tabPending'),
         count: nf.format(pending),
         href: ticketsTabHref(params, CONTRACT_PENDING),
         dot: 'warning' as const,
      },
      {
         id: 'RESOLVED',
         label: t('tabResolved'),
         count: nf.format(resolved),
         href: ticketsTabHref(params, CONTRACT_RESOLVED),
         dot: 'success' as const,
      },
      {
         id: 'CLOSED',
         label: t('tabClosed'),
         count: nf.format(closed),
         href: ticketsTabHref(params, CONTRACT_CLOSED),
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
                  label={commonT(DATE_EXPORTCOUNT_FORMAT, {
                     count: nf.format(filtered),
                  })}
                  formats={[
                     CONTRACT_XLSX,
                     CONTRACT_CSV_SEMICOLON,
                     CONTRACT_CSV,
                  ]}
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
            page={page}
            pageSize={query.pageSize}
            total={filtered}
            hrefTemplate={ticketsPageHrefTemplate(
               ROUTE_ADMIN_TICKETS_PATH,
               params
            )}
            sizeTemplate={ticketsSizeHrefTemplate(
               ROUTE_ADMIN_TICKETS_PATH,
               params
            )}
         />
      </div>
   )
}
