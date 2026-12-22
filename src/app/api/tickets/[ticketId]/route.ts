import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import {
   canTransition,
   normalizeBody,
   statusAfterCustomerReply,
} from '@/lib/tickets'
import { rejectBannedUser } from '@/lib/user-guard'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_5000 = 5000
const OPEN_2 = 'OPEN' as const
const CLOSED_2 = 'CLOSED' as const
const X_USER_ROLE = 'X-USER-ROLE' as const
const ADMIN = 'admin' as const
const X_USER_ID = 'X-USER-ID' as const
const SORT_ASCENDING = 'asc' as const
const HTTP_UNAUTHORIZED_STATUS = 401
const UNAUTHORIZED_2 = 'UNAUTHORIZED' as const
const HTTP_NOT_FOUND_STATUS = 404
const TICKET_NOT_FOUND_2 = 'TICKET_NOT_FOUND' as const
const TICKET_GET_2 = '[TICKET_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const HTTP_BAD_REQUEST_STATUS = 400
const EMPTY_REPLY_2 = 'EMPTY_REPLY' as const
const INVALID_TICKET_REPLY_2 = 'INVALID_TICKET_REPLY' as const
const TICKET_REPLY_2 = '[TICKET_REPLY]' as const
const TICKET_STATUS_NOT_REACHABLE_2 = 'TICKET_STATUS_NOT_REACHABLE' as const
const INVALID_TICKET_PATCH_2 = 'INVALID_TICKET_PATCH' as const
const TICKET_PATCH_2 = '[TICKET_PATCH]' as const

/**
 * One of the customer's own tickets.
 *
 * Ownership is the first query in every handler — `findFirst` with both
 * `id` and `customerId` — so a ticket that belongs to someone else is answered
 * exactly like one that does not exist. That is deliberate: a 403 on a known id
 * tells the caller the ticket is real, and the id space is guessable enough
 * (cuid) that the difference is worth not giving away.
 */
const replyBody = z.object({ body: z.string().min(1).max(LIMIT_5000) })
const statusBody = z.object({ status: z.enum([OPEN_2, CLOSED_2]) })

interface Params {
   params: Promise<{ ticketId: string }>
}

function customerIdOf(req: Request): string | null {
   if (req.headers.get(X_USER_ROLE) === ADMIN) return null

   return req.headers.get(X_USER_ID)
}

function ownedTicket(ticketId: string, customerId: string) {
   return prisma.ticket.findFirst({
      where: { id: ticketId, customerId },
      select: {
         id: true,
         number: true,
         subject: true,
         status: true,
         priority: true,
         lastMessageAt: true,
         createdAt: true,
         order: { select: { id: true, number: true } },
         messages: {
            orderBy: { createdAt: SORT_ASCENDING },
            select: {
               id: true,
               body: true,
               fromStaff: true,
               createdAt: true,
            },
         },
      },
   })
}

export async function GET(req: Request, { params }: Params) {
   const customerId = customerIdOf(req)
   if (!customerId)
      return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, UNAUTHORIZED_2)

   try {
      const { ticketId } = await params
      const ticket = await ownedTicket(ticketId, customerId)
      if (!ticket)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, TICKET_NOT_FOUND_2)

      /* Reading the thread is what marks the agent's answers as read. */
      await prisma.ticketMessage.updateMany({
         where: { ticketId, fromStaff: true, readAt: null },
         data: { readAt: new Date() },
      })

      return NextResponse.json(ticket)
   } catch (error) {
      console.error(TICKET_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function POSTImpl(req: Request, { params }: Params) {
   const customerId = customerIdOf(req)
   if (!customerId)
      return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, UNAUTHORIZED_2)

   const banned = await rejectBannedUser(customerId)
   if (banned) return banned

   try {
      const { ticketId } = await params
      const text = normalizeBody(replyBody.parse(await req.json()).body)
      if (!text) return getErrorResponse(HTTP_BAD_REQUEST_STATUS, EMPTY_REPLY_2)

      const ticket = await ownedTicket(ticketId, customerId)
      if (!ticket)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, TICKET_NOT_FOUND_2)

      const nextStatus = statusAfterCustomerReply(ticket.status)

      const message = await prisma.$transaction(async (tx) => {
         const created = await tx.ticketMessage.create({
            data: {
               ticketId,
               authorId: customerId,
               body: text,
               fromStaff: false,
            },
         })

         await tx.ticket.update({
            where: { id: ticketId },
            data: { status: nextStatus, lastMessageAt: created.createdAt },
         })

         return created
      })

      return NextResponse.json(message, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError)
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_TICKET_REPLY_2,
            error
         )
      if (error instanceof SyntaxError)
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_TICKET_REPLY_2
         )

      console.error(TICKET_REPLY_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

/** The customer may close their own question, and reopen it. */
async function PATCHImpl(req: Request, { params }: Params) {
   const customerId = customerIdOf(req)
   if (!customerId)
      return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, UNAUTHORIZED_2)

   try {
      const { ticketId } = await params
      const ticket = await ownedTicket(ticketId, customerId)
      if (!ticket)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, TICKET_NOT_FOUND_2)

      const { status } = statusBody.parse(await req.json())
      if (!canTransition(ticket.status, status)) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            TICKET_STATUS_NOT_REACHABLE_2
         )
      }

      await prisma.ticket.update({
         where: { id: ticketId },
         data: { status, closedAt: status === CLOSED_2 ? new Date() : null },
      })

      return NextResponse.json({ status })
   } catch (error) {
      if (error instanceof ZodError)
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_TICKET_PATCH_2,
            error
         )
      if (error instanceof SyntaxError)
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_TICKET_PATCH_2
         )

      console.error(TICKET_PATCH_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const PATCH = withBrowserMutationReceipt(PATCHImpl)
