import prisma from '@/lib/prisma'
import {
   TICKETS_PAGE_SIZE,
   buildTicketWhere,
   normalizeBody,
   normalizeSubject,
   parseTicketQuery,
   CUSTOMER_TICKET_ORDER,
} from '@/lib/tickets'
import { rejectBannedUser } from '@/lib/user-guard'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

/**
 * The customer's own tickets.
 *
 * Two rules hold every handler here: the id comes from the verified token
 * header, never from the request, and the `customerId` filter is part of the
 * query rather than something applied afterwards. A mistake in this file
 * therefore returns too few rows, never somebody else's conversation — which is
 * the failure direction that matters for a support inbox.
 */

const openTicketBody = z.object({
   subject: z.string().min(1).max(160),
   body: z.string().min(1).max(5000),
   orderId: z.string().min(1).optional().nullable(),
})

function customerIdOf(req: Request): string | null {
   if (req.headers.get('X-USER-ROLE') === 'admin') return null

   return req.headers.get('X-USER-ID')
}

export async function GET(req: Request) {
   const customerId = customerIdOf(req)
   if (!customerId) return getErrorResponse(401, 'UNAUTHORIZED')

   try {
      const url = new URL(req.url)
      const query = parseTicketQuery({
         q: url.searchParams.get('q') ?? undefined,
         status: url.searchParams.get('status') ?? undefined,
         page: url.searchParams.get('page') ?? undefined,
      })
      const where = buildTicketWhere(query, { customerId })

      const [filtered, tickets] = await Promise.all([
         prisma.ticket.count({ where }),
         prisma.ticket.findMany({
            where,
            orderBy: CUSTOMER_TICKET_ORDER,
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
               order: { select: { id: true, number: true } },
               _count: { select: { messages: true } },
               /* Filtered relation count: the badge on the customer's list is
                  "how many answers have I not read", not "how long is this". */
               messages: {
                  where: { fromStaff: true, readAt: null },
                  select: { id: true },
               },
            },
         }),
      ])

      return NextResponse.json({
         tickets: tickets.map(({ messages, ...ticket }) => ({
            ...ticket,
            unreadCount: messages.length,
         })),
         filtered,
      })
   } catch (error) {
      console.error('[TICKETS_GET]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

export async function POST(req: Request) {
   const customerId = customerIdOf(req)
   if (!customerId) return getErrorResponse(401, 'UNAUTHORIZED')

   const banned = await rejectBannedUser(customerId)
   if (banned) return banned

   try {
      const body = openTicketBody.parse(await req.json())
      const subject = normalizeSubject(body.subject)
      const text = normalizeBody(body.body)
      if (!subject || !text) return getErrorResponse(400, 'EMPTY_TICKET')

      /* An order id from the request is a claim, so it is checked against this
         customer's orders before it is stored: linking someone else's order to
         your ticket would show you its number in your own list. */
      let orderId: string | null = null
      if (body.orderId) {
         const order = await prisma.order.findFirst({
            where: { id: body.orderId, userId: customerId },
            select: { id: true },
         })
         if (!order) return getErrorResponse(400, 'ORDER_NOT_FOUND')
         orderId = order.id
      }

      const ticket = await prisma.$transaction(async (tx) => {
         const created = await tx.ticket.create({
            data: {
               subject,
               customerId,
               orderId,
               lastMessageAt: new Date(),
               messages: {
                  create: { body: text, authorId: customerId, fromStaff: false },
               },
            },
            select: { id: true, number: true, subject: true, status: true },
         })

         return created
      })

      return NextResponse.json(ticket, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError) return getErrorResponse(400, 'INVALID_TICKET', error)
      if (error instanceof SyntaxError) return getErrorResponse(400, 'INVALID_TICKET')

      console.error('[TICKETS_POST]', error)
      return getErrorResponse(500, 'Internal error')
   }
}
