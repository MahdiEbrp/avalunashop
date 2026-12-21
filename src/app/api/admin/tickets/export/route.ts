import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { buildTicketWhere, parseTicketQuery } from '@/lib/tickets'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const TICKETS = 'tickets' as const
const TICKETS_EXPORT = 'tickets-export' as const
const SORT_DESCENDING = 'desc' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_tickets_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   id: string
   number: number
   subject: string
   status: string
   priority: string
   customer: { name: string | null; email: string | null; phone: string | null }
   createdAt: Date
   lastMessageAt: Date
}
export const GET = createExportRoute<ReturnType<typeof parseTicketQuery>, Row>({
   section: TICKETS,
   rateKey: TICKETS_EXPORT,
   filenameBase: TICKETS,
   sheetName: runtimeT('sheetNameLine20'),
   sensitive: true,
   parse: parseTicketQuery,
   count: (query) => prisma.ticket.count({ where: buildTicketWhere(query) }),
   fetch: (query, take) =>
      prisma.ticket.findMany({
         where: buildTicketWhere(query),
         select: {
            id: true,
            number: true,
            subject: true,
            status: true,
            priority: true,
            customer: { select: { name: true, email: true, phone: true } },
            createdAt: true,
            lastMessageAt: true,
         },
         orderBy: [
            { priority: SORT_DESCENDING },
            { lastMessageAt: SORT_DESCENDING },
         ],
         take,
      }),
   columns: [
      { header: runtimeT('headerLine41'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine42'),
         value: (row) => row.number,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine43'),
         value: (row) => row.subject,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine45'),
         value: (row) =>
            row.customer.name ?? row.customer.email ?? row.customer.phone,
      },
      { header: runtimeT('headerLine49'), value: (row) => row.status },
      { header: runtimeT('headerLine50'), value: (row) => row.priority },
      {
         header: runtimeT('headerLine52'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
      {
         header: runtimeT('headerLine57'),
         value: (row) => row.lastMessageAt,
         kind: DATE,
      },
   ],
})
