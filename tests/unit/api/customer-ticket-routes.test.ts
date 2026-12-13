import { GET, POST } from '@/app/api/tickets/route'
import {
   GET as GET_ONE,
   PATCH as PATCH_ONE,
   POST as POST_ONE,
} from '@/app/api/tickets/[ticketId]/route'

import {
   USER,
   bodyOf,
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

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
})

const ticket = { id: 'ticket-1', number: 7, subject: 'تأخیر', status: 'OPEN' }

describe('GET /api/tickets', () => {
   it('rejects a request with no verified user header', async () => {
      expect(await statusOf(GET(get()))).toBe(401)
   })

   it('rejects an admin token: the desk does not have a customer inbox', async () => {
      const res = await GET(
         get({ 'X-USER-ID': 'owner-1', 'X-USER-ROLE': 'admin' })
      )
      expect(res.status).toBe(401)
   })

   it('scopes the query to the caller and reports unread answers', async () => {
      prismaMock.ticket.count.mockResolvedValue(1)
      prismaMock.ticket.findMany.mockResolvedValue([
         { ...ticket, messages: [{ id: 'm1' }, { id: 'm2' }] },
      ])

      const res = await GET(get(USER, 'http://localhost/api/tickets?page=2'))
      const body = (await bodyOf(res)) as unknown as {
         tickets: { unreadCount: number }[]
         filtered: number
      }

      expect(res.status).toBe(200)
      expect(prismaMock.ticket.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({ customerId: 'user-1' }),
            skip: 20,
         })
      )
      /* The filtered relation is reduced to a number before it leaves the
         route: the client gets a count, not other people's message bodies. */
      expect(body.tickets[0].unreadCount).toBe(2)
      expect(body.filtered).toBe(1)
   })

   it('answers 500 when the database fails', async () => {
      prismaMock.ticket.count.mockRejectedValue(new Error('boom'))
      expect(await statusOf(GET(get(USER)))).toBe(500)
   })
})

describe('POST /api/tickets', () => {
   const valid = { subject: '  تأخیر در ارسال ', body: 'سلام' }

   it('rejects unauthenticated callers', async () => {
      expect(await statusOf(POST(json(valid)))).toBe(401)
   })

   it('refuses a banned account before touching the database', async () => {
      /* `findUnique` is what `rejectBannedUser` reads. The gate that stamps the
         headers does not check bans, so this is the only place it happens. */
      prismaMock.user.findUnique.mockResolvedValue({ isBanned: true })

      const res = await POST(json(valid, USER))

      expect(res.status).toBe(403)
      expect(prismaMock.ticket.create).not.toHaveBeenCalled()
   })

   it('creates the ticket and its first message in one transaction', async () => {
      prismaMock.ticket.create.mockResolvedValue(ticket)

      const res = await POST(json(valid, USER))

      expect(res.status).toBe(201)
      expect(prismaMock.ticket.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               subject: 'تأخیر در ارسال',
               customerId: 'user-1',
               messages: {
                  create: {
                     body: 'سلام',
                     authorId: 'user-1',
                     fromStaff: false,
                  },
               },
            }),
         })
      )
      expect(prismaMock.$transaction).toHaveBeenCalled()
   })

   it('accepts an order the caller owns', async () => {
      prismaMock.order.findFirst.mockResolvedValue({ id: 'order-1' })
      prismaMock.ticket.create.mockResolvedValue(ticket)

      const res = await POST(json({ ...valid, orderId: 'order-1' }, USER))

      expect(res.status).toBe(201)
      expect(prismaMock.order.findFirst).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { id: 'order-1', userId: 'user-1' },
         })
      )
   })

   it('refuses an order id the caller does not own', async () => {
      prismaMock.order.findFirst.mockResolvedValue(null)

      const res = await POST(json({ ...valid, orderId: 'not-mine' }, USER))

      expect(res.status).toBe(400)
      expect(prismaMock.ticket.create).not.toHaveBeenCalled()
   })

   it('rejects a blank subject or body after normalization', async () => {
      const res = await POST(json({ subject: ' '.repeat(3), body: 'سلام' }, USER))
      expect(res.status).toBe(400)
   })

   it('rejects malformed bodies and invalid JSON', async () => {
      expect(await statusOf(POST(json({ subject: 'x' }, USER)))).toBe(400)

      const broken = new Request('http://localhost/api/tickets', {
         method: 'POST',
         headers: { 'content-type': 'application/json', ...USER },
         body: '{',
      })
      expect(await statusOf(POST(broken))).toBe(400)
   })

   it('answers 500 when the write fails', async () => {
      prismaMock.ticket.create.mockRejectedValue(new Error('boom'))
      expect(await statusOf(POST(json(valid, USER)))).toBe(500)
   })
})

describe('GET /api/tickets/[ticketId]', () => {
   it('rejects unauthenticated callers', async () => {
      expect(await statusOf(GET_ONE(get(), call({ ticketId: 't1' })))).toBe(401)
   })

   it('refuses an admin token: staff read tickets through the panel API', async () => {
      const res = await GET_ONE(
         get({ 'X-USER-ID': 'owner-1', 'X-USER-ROLE': 'admin' }),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(401)
      expect(prismaMock.ticket.findFirst).not.toHaveBeenCalled()
   })

   it('answers 404, not 403, for someone else’s ticket', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(null)

      const res = await GET_ONE(get(USER), call({ ticketId: 't1' }))

      expect(res.status).toBe(404)
      expect(prismaMock.ticket.findFirst).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { id: 't1', customerId: 'user-1' },
         })
      )
   })

   it('returns the thread and marks the staff answers as read', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue({ ...ticket, messages: [] })

      const res = await GET_ONE(get(USER), call({ ticketId: 't1' }))

      expect(res.status).toBe(200)
      expect(prismaMock.ticketMessage.updateMany).toHaveBeenCalledWith({
         where: { ticketId: 't1', fromStaff: true, readAt: null },
         data: { readAt: expect.any(Date) },
      })
   })

   it('answers 500 when the read fails', async () => {
      prismaMock.ticket.findFirst.mockRejectedValue(new Error('boom'))
      expect(await statusOf(GET_ONE(get(USER), call({ ticketId: 't1' })))).toBe(
         500
      )
   })
})

describe('POST /api/tickets/[ticketId]', () => {
   it('rejects unauthenticated callers', async () => {
      expect(
         await statusOf(POST_ONE(json({ body: 'x' }), call({ ticketId: 't1' })))
      ).toBe(401)
   })

   it('refuses a banned account before reading the ticket', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ isBanned: true })

      const res = await POST_ONE(
         json({ body: 'سلام' }, USER),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(403)
      expect(prismaMock.ticketMessage.create).not.toHaveBeenCalled()
   })

   it('adds the reply and moves the ticket back to the queue', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue({ ...ticket, status: 'PENDING' })
      prismaMock.ticketMessage.create.mockResolvedValue({
         id: 'm1',
         createdAt: new Date('2026-01-01'),
      })

      const res = await POST_ONE(
         json({ body: '  هنوز نرسیده  ' }, USER),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(201)
      expect(prismaMock.ticketMessage.create).toHaveBeenCalledWith({
         data: {
            ticketId: 't1',
            authorId: 'user-1',
            body: 'هنوز نرسیده',
            fromStaff: false,
         },
      })
      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ status: 'OPEN' }),
         })
      )
   })

   it('does not reopen a closed ticket when the customer replies', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue({ ...ticket, status: 'CLOSED' })
      prismaMock.ticketMessage.create.mockResolvedValue({
         id: 'm1',
         createdAt: new Date(),
      })

      await POST_ONE(json({ body: 'ممنون' }, USER), call({ ticketId: 't1' }))

      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ status: 'CLOSED' }),
         })
      )
   })

   it('answers 404 for a ticket the caller does not own', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(null)

      const res = await POST_ONE(
         json({ body: 'سلام' }, USER),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(404)
      expect(prismaMock.ticketMessage.create).not.toHaveBeenCalled()
   })

   it('rejects a blank reply', async () => {
      const res = await POST_ONE(
         json({ body: ' '.repeat(3) }, USER),
         call({ ticketId: 't1' })
      )
      expect(res.status).toBe(400)
   })

   it('rejects a body that is only whitespace', async () => {
      const res = await POST_ONE(
         json({ body: ' '.repeat(2) + '\n\t' }, USER),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(400)
      expect(prismaMock.ticketMessage.create).not.toHaveBeenCalled()
   })

   it('rejects malformed bodies and invalid JSON', async () => {
      expect(
         await statusOf(
            POST_ONE(json({}, USER), call({ ticketId: 't1' }))
         )
      ).toBe(400)

      const broken = new Request('http://localhost/api/tickets/t1', {
         method: 'POST',
         headers: { 'content-type': 'application/json', ...USER },
         body: '{',
      })
      expect(await statusOf(POST_ONE(broken, call({ ticketId: 't1' })))).toBe(400)
   })

   it('answers 500 when the write fails', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(ticket)
      prismaMock.ticketMessage.create.mockRejectedValue(new Error('boom'))

      expect(
         await statusOf(
            POST_ONE(json({ body: 'x' }, USER), call({ ticketId: 't1' }))
         )
      ).toBe(500)
   })
})

describe('PATCH /api/tickets/[ticketId]', () => {
   it('rejects unauthenticated callers', async () => {
      expect(
         await statusOf(
            PATCH_ONE(json({ status: 'CLOSED' }), call({ ticketId: 't1' }))
         )
      ).toBe(401)
   })

   it('closes a ticket the customer owns and stamps closedAt', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(ticket)

      const res = await PATCH_ONE(
         json({ status: 'CLOSED' }, USER),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(200)
      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: { status: 'CLOSED', closedAt: expect.any(Date) },
         })
      )
   })

   it('reopening clears closedAt', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue({
         ...ticket,
         status: 'CLOSED',
      })

      await PATCH_ONE(json({ status: 'OPEN' }, USER), call({ ticketId: 't1' }))

      expect(prismaMock.ticket.update).toHaveBeenCalledWith(
         expect.objectContaining({
            data: { status: 'OPEN', closedAt: null },
         })
      )
   })

   it('refuses a status outside the two the customer owns', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(ticket)

      const res = await PATCH_ONE(
         json({ status: 'RESOLVED' }, USER),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(400)
      expect(prismaMock.ticket.update).not.toHaveBeenCalled()
   })

   it('refuses a transition the state machine forbids', async () => {
      /* The body only allows OPEN and CLOSED, so the one unreachable pair left
         is closing a ticket that is already closed. */
      prismaMock.ticket.findFirst.mockResolvedValue({
         ...ticket,
         status: 'CLOSED',
      })

      const res = await PATCH_ONE(
         json({ status: 'CLOSED' }, USER),
         call({ ticketId: 't1' })
      )

      expect(res.status).toBe(400)
      expect(prismaMock.ticket.update).not.toHaveBeenCalled()
   })

   it('answers 404 for a ticket the caller does not own', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(null)

      expect(
         await statusOf(
            PATCH_ONE(json({ status: 'CLOSED' }, USER), call({ ticketId: 't1' }))
         )
      ).toBe(404)
   })

   it('rejects malformed bodies and invalid JSON', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(ticket)

      expect(
         await statusOf(
            PATCH_ONE(json({ status: 'NOPE' }, USER), call({ ticketId: 't1' }))
         )
      ).toBe(400)

      const broken = new Request('http://localhost/api/tickets/t1', {
         method: 'PATCH',
         headers: { 'content-type': 'application/json', ...USER },
         body: '{',
      })
      expect(await statusOf(PATCH_ONE(broken, call({ ticketId: 't1' })))).toBe(400)
   })

   it('answers 500 when the update fails', async () => {
      prismaMock.ticket.findFirst.mockResolvedValue(ticket)
      prismaMock.ticket.update.mockRejectedValue(new Error('boom'))

      expect(
         await statusOf(
            PATCH_ONE(json({ status: 'CLOSED' }, USER), call({ ticketId: 't1' }))
         )
      ).toBe(500)
   })
})
