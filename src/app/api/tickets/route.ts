import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import {
   CUSTOMER_TICKET_ORDER,
   TICKETS_PAGE_SIZE,
   buildTicketWhere,
   normalizeBody,
   normalizeSubject,
   parseTicketQuery,
} from '@/lib/tickets'
import { rejectBannedUser } from '@/lib/user-guard'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_160 = 160
const LIMIT_5000 = 5000
const X_USER_ROLE = 'X-USER-ROLE' as const
const ADMIN = 'admin' as const
const X_USER_ID = 'X-USER-ID' as const
const HTTP_UNAUTHORIZED_STATUS = 401
const UNAUTHORIZED_2 = 'UNAUTHORIZED' as const
const Q_Q_URL_SEARCH_PARAMS_GET = 'q' as const
const STATUS = 'status' as const
const PAGE = 'page' as const
const TICKETS_GET_2 = '[TICKETS_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const HTTP_BAD_REQUEST_STATUS = 400
const EMPTY_TICKET_2 = 'EMPTY_TICKET' as const
const ORDER_NOT_FOUND_2 = 'ORDER_NOT_FOUND' as const
const INVALID_TICKET_2 = 'INVALID_TICKET' as const
const TICKETS_POST_2 = '[TICKETS_POST]' as const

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
   subject: z.string().min(1).max(LIMIT_160),
   body: z.string().min(1).max(LIMIT_5000),
   orderId: z.string().min(1).optional().nullable(),
})

function customerIdOf(req: Request): string | null {
   if (req.headers.get(X_USER_ROLE) === ADMIN) return null

   return req.headers.get(X_USER_ID)
}

export async function GET(req: Request) {
   const customerId = customerIdOf(req)
   if (!customerId)
      return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, UNAUTHORIZED_2)

   try {
      const url = new URL(req.url)
      const query = parseTicketQuery({
         q: url.searchParams.get(Q_Q_URL_SEARCH_PARAMS_GET) ?? undefined,
         status: url.searchParams.get(STATUS) ?? undefined,
         page: url.searchParams.get(PAGE) ?? undefined,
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
      console.error(TICKETS_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function POSTImpl(req: Request) {
   const customerId = customerIdOf(req)
   if (!customerId)
      return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, UNAUTHORIZED_2)

   const banned = await rejectBannedUser(customerId)
   if (banned) return banned

   try {
      const body = openTicketBody.parse(await req.json())
      const subject = normalizeSubject(body.subject)
      const text = normalizeBody(body.body)
      if (!subject || !text)
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, EMPTY_TICKET_2)

      /* An order id from the request is a claim, so it is checked against this
         customer's orders before it is stored: linking someone else's order to
         your ticket would show you its number in your own list. */
      let orderId: string | null = null
      if (body.orderId) {
         const order = await prisma.order.findFirst({
            where: { id: body.orderId, userId: customerId },
            select: { id: true },
         })
         if (!order)
            return getErrorResponse(HTTP_BAD_REQUEST_STATUS, ORDER_NOT_FOUND_2)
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
                  create: {
                     body: text,
                     authorId: customerId,
                     fromStaff: false,
                  },
               },
            },
            select: { id: true, number: true, subject: true, status: true },
         })

         return created
      })

      return NextResponse.json(ticket, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError)
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_TICKET_2,
            error
         )
      if (error instanceof SyntaxError)
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_TICKET_2)

      console.error(TICKETS_POST_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
