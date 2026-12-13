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

/**
 * One of the customer's own tickets.
 *
 * Ownership is the first query in every handler — `findFirst` with both
 * `id` and `customerId` — so a ticket that belongs to someone else is answered
 * exactly like one that does not exist. That is deliberate: a 403 on a known id
 * tells the caller the ticket is real, and the id space is guessable enough
 * (cuid) that the difference is worth not giving away.
 */
const replyBody = z.object({ body: z.string().min(1).max(5000) })
const statusBody = z.object({ status: z.enum(['OPEN', 'CLOSED']) })

interface Params {
   params: Promise<{ ticketId: string }>
}

function customerIdOf(req: Request): string | null {
   if (req.headers.get('X-USER-ROLE') === 'admin') return null

   return req.headers.get('X-USER-ID')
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
            orderBy: { createdAt: 'asc' },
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
   if (!customerId) return getErrorResponse(401, 'UNAUTHORIZED')

   try {
      const { ticketId } = await params
      const ticket = await ownedTicket(ticketId, customerId)
      if (!ticket) return getErrorResponse(404, 'TICKET_NOT_FOUND')

      /* Reading the thread is what marks the agent's answers as read. */
      await prisma.ticketMessage.updateMany({
         where: { ticketId, fromStaff: true, readAt: null },
         data: { readAt: new Date() },
      })

      return NextResponse.json(ticket)
   } catch (error) {
      console.error('[TICKET_GET]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

export async function POST(req: Request, { params }: Params) {
   const customerId = customerIdOf(req)
   if (!customerId) return getErrorResponse(401, 'UNAUTHORIZED')

   const banned = await rejectBannedUser(customerId)
   if (banned) return banned

   try {
      const { ticketId } = await params
      const text = normalizeBody(replyBody.parse(await req.json()).body)
      if (!text) return getErrorResponse(400, 'EMPTY_REPLY')

      const ticket = await ownedTicket(ticketId, customerId)
      if (!ticket) return getErrorResponse(404, 'TICKET_NOT_FOUND')

      const nextStatus = statusAfterCustomerReply(ticket.status)

      const message = await prisma.$transaction(async (tx) => {
         const created = await tx.ticketMessage.create({
            data: { ticketId, authorId: customerId, body: text, fromStaff: false },
         })

         await tx.ticket.update({
            where: { id: ticketId },
            data: { status: nextStatus, lastMessageAt: created.createdAt },
         })

         return created
      })

      return NextResponse.json(message, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError) return getErrorResponse(400, 'INVALID_TICKET_REPLY', error)
      if (error instanceof SyntaxError) return getErrorResponse(400, 'INVALID_TICKET_REPLY')

      console.error('[TICKET_REPLY]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

/** The customer may close their own question, and reopen it. */
export async function PATCH(req: Request, { params }: Params) {
   const customerId = customerIdOf(req)
   if (!customerId) return getErrorResponse(401, 'UNAUTHORIZED')

   try {
      const { ticketId } = await params
      const ticket = await ownedTicket(ticketId, customerId)
      if (!ticket) return getErrorResponse(404, 'TICKET_NOT_FOUND')

      const { status } = statusBody.parse(await req.json())
      if (!canTransition(ticket.status, status)) {
         return getErrorResponse(400, 'TICKET_STATUS_NOT_REACHABLE')
      }

      await prisma.ticket.update({
         where: { id: ticketId },
         data: { status, closedAt: status === 'CLOSED' ? new Date() : null },
      })

      return NextResponse.json({ status })
   } catch (error) {
      if (error instanceof ZodError) return getErrorResponse(400, 'INVALID_TICKET_PATCH', error)
      if (error instanceof SyntaxError) return getErrorResponse(400, 'INVALID_TICKET_PATCH')

      console.error('[TICKET_PATCH]', error)
      return getErrorResponse(500, 'Internal error')
   }
}
