import { clampPage } from '@/lib/admin/list-query'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import {
   STAFF_TICKET_ORDER,
   buildTicketWhere,
   parseTicketQuery,
} from '@/lib/tickets'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'

const TICKETS = 'tickets' as const
const READ = 'read' as const
const Q_Q_URL_SEARCH_PARAMS_GET = 'q' as const
const STATUS = 'status' as const
const PRIORITY = 'priority' as const
const PAGE = 'page' as const
const ADMIN_TICKETS_GET_2 = '[ADMIN_TICKETS_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

/**
 * The support queue.
 *
 * Read-only: an agent changes a ticket through `/api/admin/tickets/[ticketId]`,
 * where the ticket is in the URL and a status change and a reply arrive
 * together. Listing does not need a write path, so it does not have one.
 */
export async function GET(req: Request) {
   if (!(await requirePermission(req, TICKETS, READ))) return forbidden()

   try {
      const url = new URL(req.url)
      const query = parseTicketQuery({
         q: url.searchParams.get(Q_Q_URL_SEARCH_PARAMS_GET) ?? undefined,
         status: url.searchParams.get(STATUS) ?? undefined,
         priority: url.searchParams.get(PRIORITY) ?? undefined,
         page: url.searchParams.get(PAGE) ?? undefined,
         per: url.searchParams.get('per') ?? undefined,
      })
      const where = buildTicketWhere(query)

      const filtered = await prisma.ticket.count({ where })
      const page = clampPage(query.page, filtered, query.pageSize)
      const [total, tickets] = await Promise.all([
         prisma.ticket.count(),
         prisma.ticket.findMany({
            where,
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
               customer: {
                  select: { id: true, name: true, email: true, phone: true },
               },
               order: { select: { id: true, number: true } },
               _count: { select: { messages: true } },
            },
         }),
      ])

      return NextResponse.json({ tickets, total, filtered })
   } catch (error) {
      console.error(ADMIN_TICKETS_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}
