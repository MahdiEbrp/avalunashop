import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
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

const LIMIT_5000 = 5000
const OPEN_2 = 'OPEN' as const
const PENDING_2 = 'PENDING' as const
const RESOLVED_2 = 'RESOLVED' as const
const CLOSED_2 = 'CLOSED' as const
const LOW_PRIORITY_Z_ENUM_LOW = 'LOW' as const
const NORMAL_2 = 'NORMAL' as const
const HIGH_2 = 'HIGH' as const
const URGENT_2 = 'URGENT' as const
const SORT_ASCENDING = 'asc' as const
const TICKETS = 'tickets' as const
const READ = 'read' as const
const HTTP_NOT_FOUND_STATUS = 404
const TICKET_NOT_FOUND_2 = 'TICKET_NOT_FOUND' as const
const ADMIN_TICKET_GET_2 = '[ADMIN_TICKET_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const WRITE = 'write' as const
const HTTP_BAD_REQUEST_STATUS = 400
const EMPTY_REPLY_2 = 'EMPTY_REPLY' as const
const TICKET_REPLY_2 = 'TICKET_REPLY' as const
const TICKET = 'Ticket' as const
const INVALID_TICKET_REPLY_2 = 'INVALID_TICKET_REPLY' as const
const ADMIN_TICKET_REPLY_2 = '[ADMIN_TICKET_REPLY]' as const
const TICKET_STATUS_NOT_REACHABLE_2 = 'TICKET_STATUS_NOT_REACHABLE' as const
const TICKET_STATUS_CHANGE_2 = 'TICKET_STATUS_CHANGE' as const
const INVALID_TICKET_PATCH_2 = 'INVALID_TICKET_PATCH' as const
const TICKET_PRIORITY_CHANGE_2 = 'TICKET_PRIORITY_CHANGE' as const
const ADMIN_TICKET_PATCH_2 = '[ADMIN_TICKET_PATCH]' as const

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
   body: z.string().min(1).max(LIMIT_5000),
})

const statusBody = z.object({
   status: z.enum([OPEN_2, PENDING_2, RESOLVED_2, CLOSED_2]),
})

const priorityBody = z.object({
   priority: z.enum([LOW_PRIORITY_Z_ENUM_LOW, NORMAL_2, HIGH_2, URGENT_2]),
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
            orderBy: { createdAt: SORT_ASCENDING },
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
   if (!(await requirePermission(req, TICKETS, READ))) return forbidden()

   try {
      const { ticketId } = await params
      const ticket = await loadTicket(ticketId)
      if (!ticket)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, TICKET_NOT_FOUND_2)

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
      console.error(ADMIN_TICKET_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function POSTImpl(req: Request, { params }: Params) {
   const actor = await requirePermission(req, TICKETS, WRITE)
   if (!actor) return forbidden()

   try {
      const { ticketId } = await params
      const body = replyBody.parse(await req.json())
      const text = normalizeBody(body.body)
      if (!text) return getErrorResponse(HTTP_BAD_REQUEST_STATUS, EMPTY_REPLY_2)

      const ticket = await loadTicket(ticketId)
      if (!ticket)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, TICKET_NOT_FOUND_2)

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
            actorRole: auditActorRole(actor.roles),
            action: TICKET_REPLY_2,
            entityType: TICKET,
            entityId: ticketId,
            metadata: { number: ticket.number, status: nextStatus },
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

      console.error(ADMIN_TICKET_REPLY_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

/** Moves a ticket along the transition table, and says why in the trail. */
async function PATCHImpl(req: Request, { params }: Params) {
   const actor = await requirePermission(req, TICKETS, WRITE)
   if (!actor) return forbidden()

   try {
      const { ticketId } = await params
      const payload = await req.json()
      const ticket = await loadTicket(ticketId)
      if (!ticket)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, TICKET_NOT_FOUND_2)

      const status = statusBody.safeParse(payload)
      if (status.success) {
         /* `statusBody` already constrained the value to the enum, so the only
            question left is whether this ticket may move there. */
         if (!canTransition(ticket.status, status.data.status)) {
            return getErrorResponse(
               HTTP_BAD_REQUEST_STATUS,
               TICKET_STATUS_NOT_REACHABLE_2
            )
         }

         await prisma.$transaction(async (tx) => {
            await tx.ticket.update({
               where: { id: ticketId },
               data: {
                  status: status.data.status,
                  closedAt: status.data.status === CLOSED_2 ? new Date() : null,
               },
            })

            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: TICKET_STATUS_CHANGE_2,
               entityType: TICKET,
               entityId: ticketId,
               changes: {
                  status: { from: ticket.status, to: status.data.status },
               },
               metadata: { number: ticket.number },
            })
         })

         return NextResponse.json({ status: status.data.status })
      }

      const priority = priorityBody.safeParse(payload)
      if (!priority.success) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_TICKET_PATCH_2
         )
      }

      await prisma.$transaction(async (tx) => {
         await tx.ticket.update({
            where: { id: ticketId },
            data: { priority: priority.data.priority },
         })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: TICKET_PRIORITY_CHANGE_2,
            entityType: TICKET,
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
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_TICKET_PATCH_2
         )
      }

      console.error(ADMIN_TICKET_PATCH_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const PATCH = withBrowserMutationReceipt(PATCHImpl)
