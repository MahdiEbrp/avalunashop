import {
   GET as GET_ONE,
   PATCH,
   POST,
} from '@/app/api/admin/tickets/[ticketId]/route'
import { GET } from '@/app/api/admin/tickets/route'

import {
   ADMIN,
   call,
   get,
   json,
   prismaMock,
   silenceConsole,
   statusOf,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

/* The gate selects `isActive` and role *ids*, not names: this is the shape a
   real `User` row comes back in, so the fixture is the row, not a guess. */
const owner = {
   id: 'owner-1',
   isActive: true,
   roles: [{ roleId: 'owner' }],
}

const ticket = {
   id: 'ticket-1',
   number: 7,
   subject: 'تأخیر در ارسال',
   status: 'OPEN',
   priority: 'NORMAL',
   customerId: 'user-1',
   messages: [],
}

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   /* The permission gate reads the actor; the panel always answers with a live
      owner so the route's own reads are the only variable in each test. */
   prismaMock.user.findUnique.mockResolvedValue(owner)
})

describe('GET /api/admin/tickets', () => {
   it('refuses an unauthenticated caller', async () => {
      expect(await statusOf(GET(get()))).toBe(403)
   })

   it('lists the queue with the total and the filtered count', async () => {
      /* Filtered count first (clamped page), then the total. */
      prismaMock.ticket.count.mockResolvedValueOnce(3).mockResolvedValueOnce(12)
      prismaMock.ticket.findMany.mockResolvedValue([{ id: 'ticket-1' }])

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/tickets?status=OPEN&page=2')
      )
      const body = (await response.json()) as unknown as {
         tickets: unknown[]
         total: number
         filtered: number
      }

      expect(response.status).toBe(200)
      expect(body).toEqual({
         tickets: [{ id: 'ticket-1' }],
         total: 12,
         filtered: 3,
      })
      /* 3 filtered rows have no page 2: the page clamps to 1. */
      expect(prismaMock.ticket.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ skip: 0 })
      )
   })

   it('answers 500 when the queue cannot be read', async () => {
      prismaMock.ticket.count.mockRejectedValue(new Error('boom'))
      expect(await statusOf(GET(get(ADMIN)))).toBe(500)
   })
})

describe('GET /api/admin/tickets/[ticketId]', () => {
   it('refuses an unauthenticated caller', async () => {
      expect(
         await statusOf(GET_ONE(get(), call({ ticketId: 'ticket-1' })))
      ).toBe(403)
   })

   it('answers 404 for an unknown ticket', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(null)

      const response = await GET_ONE(get(ADMIN), call({ ticketId: 'nope' }))

      expect(response.status).toBe(404)
      expect(prismaMock.ticketMessage.updateMany).not.toHaveBeenCalled()
   })

   it('returns the thread and marks the customer’s messages read', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)

      const response = await GET_ONE(get(ADMIN), call({ ticketId: 'ticket-1' }))

      expect(response.status).toBe(200)
      expect(prismaMock.ticketMessage.updateMany).toHaveBeenCalledWith({
         where: { ticketId: 'ticket-1', fromStaff: false, readAt: null },
         data: { readAt: expect.any(Date) },
      })
   })

   it('answers 500 when the ticket cannot be read', async () => {
      prismaMock.ticket.findUnique.mockRejectedValue(new Error('boom'))
      expect(
         await statusOf(GET_ONE(get(ADMIN), call({ ticketId: 'ticket-1' })))
      ).toBe(500)
   })
})

describe('POST /api/admin/tickets/[ticketId]', () => {
   it('refuses an unauthenticated caller', async () => {
      expect(
         await statusOf(
            POST(json({ body: 'x' }), call({ ticketId: 'ticket-1' }))
         )
      ).toBe(403)
   })

   it('stores the reply, moves the status and writes one audit row', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)
      prismaMock.ticketMessage.create.mockResolvedValue({
         id: 'message-1',
         createdAt: new Date('2026-01-01'),
      })

      const response = await POST(
         json({ body: '  ارسال شد  ' }, ADMIN),
         call({ ticketId: 'ticket-1' })
      )

      expect(response.status).toBe(201)
      expect(prismaMock.ticketMessage.create).toHaveBeenCalledWith({
         data: {
            ticketId: 'ticket-1',
            authorId: 'owner-1',
            body: 'ارسال شد',
            fromStaff: true,
         },
      })
      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ status: 'PENDING' }),
         })
      )
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               action: 'TICKET_REPLY',
               entityType: 'Ticket',
               entityId: 'ticket-1',
            }),
         })
      )
   })

   it('answers 404 for an unknown ticket', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(null)

      const response = await POST(
         json({ body: 'سلام' }, ADMIN),
         call({ ticketId: 'nope' })
      )

      expect(response.status).toBe(404)
      expect(prismaMock.ticketMessage.create).not.toHaveBeenCalled()
   })

   it('rejects an empty reply, a malformed body and broken JSON', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)

      expect(
         await statusOf(
            POST(
               json({ body: ' '.repeat(3) }, ADMIN),
               call({ ticketId: 'ticket-1' })
            )
         )
      ).toBe(400)
      expect(
         await statusOf(POST(json({}, ADMIN), call({ ticketId: 'ticket-1' })))
      ).toBe(400)

      const broken = new Request(
         'http://localhost/api/admin/tickets/ticket-1',
         {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...ADMIN },
            body: '{',
         }
      )
      expect(await statusOf(POST(broken, call({ ticketId: 'ticket-1' })))).toBe(
         400
      )
   })

   it('answers 500 when the transaction fails', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)
      prismaMock.ticketMessage.create.mockRejectedValue(new Error('boom'))

      expect(
         await statusOf(
            POST(json({ body: 'سلام' }, ADMIN), call({ ticketId: 'ticket-1' }))
         )
      ).toBe(500)
   })
})

describe('PATCH /api/admin/tickets/[ticketId]', () => {
   it('refuses an unauthenticated caller', async () => {
      expect(
         await statusOf(
            PATCH(json({ status: 'PENDING' }), call({ ticketId: 'ticket-1' }))
         )
      ).toBe(403)
   })

   it('changes the status along a reachable transition and audits it', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)

      const response = await PATCH(
         json({ status: 'RESOLVED' }, ADMIN),
         call({ ticketId: 'ticket-1' })
      )

      expect(response.status).toBe(200)
      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ status: 'RESOLVED' }),
         })
      )
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ action: 'TICKET_STATUS_CHANGE' }),
         })
      )
   })

   it('stamps closedAt when the transition lands on CLOSED', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)

      await PATCH(
         json({ status: 'CLOSED' }, ADMIN),
         call({ ticketId: 'ticket-1' })
      )

      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: { status: 'CLOSED', closedAt: expect.any(Date) },
         })
      )
   })

   it('clears closedAt when a closed ticket is reopened', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue({
         ...ticket,
         status: 'CLOSED',
      })

      await PATCH(
         json({ status: 'OPEN' }, ADMIN),
         call({ ticketId: 'ticket-1' })
      )

      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({ data: { status: 'OPEN', closedAt: null } })
      )
   })

   it('refuses a transition the state machine forbids', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue({
         ...ticket,
         status: 'CLOSED',
      })

      const response = await PATCH(
         json({ status: 'RESOLVED' }, ADMIN),
         call({ ticketId: 'ticket-1' })
      )

      expect(response.status).toBe(400)
      expect(prismaMock.ticket.update).not.toHaveBeenCalled()
   })

   it('changes the priority and audits it', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)

      const response = await PATCH(
         json({ priority: 'URGENT' }, ADMIN),
         call({ ticketId: 'ticket-1' })
      )

      expect(response.status).toBe(200)
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ action: 'TICKET_PRIORITY_CHANGE' }),
         })
      )
   })

   it('answers 404 for an unknown ticket', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(null)

      expect(
         await statusOf(
            PATCH(json({ status: 'OPEN' }, ADMIN), call({ ticketId: 'nope' }))
         )
      ).toBe(404)
   })

   it('rejects malformed bodies and broken JSON', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)

      expect(
         await statusOf(
            PATCH(
               json({ status: 'NOT_A_STATUS' }, ADMIN),
               call({ ticketId: 'ticket-1' })
            )
         )
      ).toBe(400)

      const broken = new Request(
         'http://localhost/api/admin/tickets/ticket-1',
         {
            method: 'PATCH',
            headers: { 'content-type': 'application/json', ...ADMIN },
            body: '{',
         }
      )
      expect(
         await statusOf(PATCH(broken, call({ ticketId: 'ticket-1' })))
      ).toBe(400)
   })

   it('answers 500 when the update fails', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(ticket)
      prismaMock.ticket.update.mockRejectedValue(new Error('boom'))

      expect(
         await statusOf(
            PATCH(
               json({ status: 'RESOLVED' }, ADMIN),
               call({ ticketId: 'ticket-1' })
            )
         )
      ).toBe(500)
   })
})
