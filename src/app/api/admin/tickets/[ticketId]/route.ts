import { recordAudit } from '@/lib/audit'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import {
   canTransition,
   normalizeBody,
   statusAfterStaffReply,
} from '@/lib/tickets'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

/**
 * One ticket, from the agent's side.
 *
 * A reply and a status change arrive in the same request because an agent does
 * them together: writing "we have shipped it" and moving the ticket to
 * `PENDING` is one action in the panel and one transaction here. A separate
 * endpoint for each would let a reply land without its status and leave the
 * queue wrong until someone noticed.
 */
const replyBody = z.object({
   body: z.string().min(1).max(5000),
})

const statusBody = z.object({
   status: z.enum(['OPEN', 'PENDING', 'RESOLVED', 'CLOSED']),
})

const priorityBody = z.object({
   priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
})

interface Params {
   params: Promise<{ ticketId: string }>
}

/**
 * The ticket with its thread, or `null`.
 *
 * Every handler starts here so none of them can act on a ticket that does not
 * exist: a 404 is better than an audit row pointing at nothing.
 */
function loadTicket(ticketId: string) {
   return prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
         id: true,
         number: true,
         status: true,
         priority: true,
         customerId: true,
         subject: true,
         messages: {
            orderBy: { createdAt: 'asc' },
            select: {
               id: true,
               body: true,
               fromStaff: true,
               readAt: true,
               createdAt: true,
               author: { select: { id: true, name: true, email: true } },
            },
         },
      },
   })
}

export async function GET(req: Request, { params }: Params) {
   if (!(await requirePermission(req, 'tickets', 'read'))) return forbidden()

   try {
      const { ticketId } = await params
      const ticket = await loadTicket(ticketId)
      if (!ticket) return getErrorResponse(404, 'TICKET_NOT_FOUND')

      /* Opening a ticket in the panel is reading it: the customer's messages in
         it stop being unread for the shop. Written here rather than in the page
         because the page is a server component with no request context to
         attribute the read to. */
      await prisma.ticketMessage.updateMany({
         where: { ticketId, fromStaff: false, readAt: null },
         data: { readAt: new Date() },
      })

      return NextResponse.json(ticket)
   } catch (error) {
      console.error('[ADMIN_TICKET_GET]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

export async function POST(req: Request, { params }: Params) {
   const actor = await requirePermission(req, 'tickets', 'write')
   if (!actor) return forbidden()

   try {
      const { ticketId } = await params
      const body = replyBody.parse(await req.json())
      const text = normalizeBody(body.body)
      if (!text) return getErrorResponse(400, 'EMPTY_REPLY')

      const ticket = await loadTicket(ticketId)
      if (!ticket) return getErrorResponse(404, 'TICKET_NOT_FOUND')

      const nextStatus = statusAfterStaffReply(ticket.status)

      const message = await prisma.$transaction(async (tx) => {
         const created = await tx.ticketMessage.create({
            data: {
               ticketId,
               authorId: actor.id,
               body: text,
               fromStaff: true,
            },
         })

         await tx.ticket.update({
            where: { id: ticketId },
            data: { status: nextStatus, lastMessageAt: created.createdAt },
         })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: 'admin',
            action: 'TICKET_REPLY',
            entityType: 'Ticket',
            entityId: ticketId,
            metadata: { number: ticket.number, status: nextStatus },
         })

         return created
      })

      return NextResponse.json(message, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError) return getErrorResponse(400, 'INVALID_TICKET_REPLY', error)
      if (error instanceof SyntaxError) return getErrorResponse(400, 'INVALID_TICKET_REPLY')

      console.error('[ADMIN_TICKET_REPLY]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

/** Moves a ticket along the transition table, and says why in the trail. */
export async function PATCH(req: Request, { params }: Params) {
   const actor = await requirePermission(req, 'tickets', 'write')
   if (!actor) return forbidden()

   try {
      const { ticketId } = await params
      const payload = await req.json()
      const ticket = await loadTicket(ticketId)
      if (!ticket) return getErrorResponse(404, 'TICKET_NOT_FOUND')

      const status = statusBody.safeParse(payload)
      if (status.success) {
         /* `statusBody` already constrained the value to the enum, so the only
            question left is whether this ticket may move there. */
         if (!canTransition(ticket.status, status.data.status)) {
            return getErrorResponse(400, 'TICKET_STATUS_NOT_REACHABLE')
         }

         await prisma.$transaction(async (tx) => {
            await tx.ticket.update({
               where: { id: ticketId },
               data: {
                  status: status.data.status,
                  closedAt: status.data.status === 'CLOSED' ? new Date() : null,
               },
            })

            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: 'admin',
               action: 'TICKET_STATUS_CHANGE',
               entityType: 'Ticket',
               entityId: ticketId,
               changes: { status: { from: ticket.status, to: status.data.status } },
               metadata: { number: ticket.number },
            })
         })

         return NextResponse.json({ status: status.data.status })
      }

      const priority = priorityBody.safeParse(payload)
      if (!priority.success) {
         return getErrorResponse(400, 'INVALID_TICKET_PATCH')
      }

      await prisma.$transaction(async (tx) => {
         await tx.ticket.update({
            where: { id: ticketId },
            data: { priority: priority.data.priority },
         })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: 'admin',
            action: 'TICKET_PRIORITY_CHANGE',
            entityType: 'Ticket',
            entityId: ticketId,
            changes: {
               priority: { from: ticket.priority, to: priority.data.priority },
            },
            metadata: { number: ticket.number },
         })
      })

      return NextResponse.json({ priority: priority.data.priority })
   } catch (error) {
      if (error instanceof SyntaxError) {
         return getErrorResponse(400, 'INVALID_TICKET_PATCH')
      }

      console.error('[ADMIN_TICKET_PATCH]', error)
      return getErrorResponse(500, 'Internal error')
   }
}
