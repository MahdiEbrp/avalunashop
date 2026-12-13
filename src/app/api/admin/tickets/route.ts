import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import {
   STAFF_TICKET_ORDER,
   TICKETS_PAGE_SIZE,
   buildTicketWhere,
   parseTicketQuery,
} from '@/lib/tickets'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'

/**
 * The support queue.
 *
 * Read-only: an agent changes a ticket through `/api/admin/tickets/[ticketId]`,
 * where the ticket is in the URL and a status change and a reply arrive
 * together. Listing does not need a write path, so it does not have one.
 */
export async function GET(req: Request) {
   if (!(await requirePermission(req, 'tickets', 'read'))) return forbidden()

   try {
      const url = new URL(req.url)
      const query = parseTicketQuery({
         q: url.searchParams.get('q') ?? undefined,
         status: url.searchParams.get('status') ?? undefined,
         priority: url.searchParams.get('priority') ?? undefined,
         page: url.searchParams.get('page') ?? undefined,
      })
      const where = buildTicketWhere(query)

      const [total, filtered, tickets] = await Promise.all([
         prisma.ticket.count(),
         prisma.ticket.count({ where }),
         prisma.ticket.findMany({
            where,
            orderBy: STAFF_TICKET_ORDER,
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
               customer: { select: { id: true, name: true, email: true, phone: true } },
               order: { select: { id: true, number: true } },
               _count: { select: { messages: true } },
            },
         }),
      ])

      return NextResponse.json({ tickets, total, filtered })
   } catch (error) {
      console.error('[ADMIN_TICKETS_GET]', error)
      return getErrorResponse(500, 'Internal error')
   }
}
