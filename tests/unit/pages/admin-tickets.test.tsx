import AdminTicketPage from '@/app/admin/(dashboard)/tickets/[ticketId]/page'
import TicketsPage from '@/app/admin/(dashboard)/tickets/page'
import { render, screen, within } from '@testing-library/react'

import { signInAsAdmin } from '../support/admin-actor'
import { prismaMock } from '../support/db'
import { NotFoundError, notFound } from '../support/navigation'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/navigation', () => import('../support/navigation'))

const ticketRow = {
   id: 'ticket-1',
   number: 7,
   subject: 'تأخیر در ارسال',
   status: 'OPEN' as const,
   priority: 'URGENT' as const,
   lastMessageAt: new Date('2026-12-01T10:00:00Z'),
   createdAt: new Date('2026-11-30T10:00:00Z'),
   customer: { name: 'سارا', email: 'sara@example.com', phone: null },
   order: { number: 1042 },
   _count: { messages: 3 },
}

function mockCounts(values: number[]) {
   prismaMock.ticket.count.mockReset()
   for (const value of values) {
      prismaMock.ticket.count.mockResolvedValueOnce(value)
   }
}

beforeEach(() => {
   signInAsAdmin()
   vi.clearAllMocks()
})

describe('the admin ticket queue', () => {
   it('counts each status, filters the table and keeps the filters in the pager', async () => {
      mockCounts([40, 12, 9, 15, 4, 9])
      prismaMock.ticket.findMany.mockResolvedValue([ticketRow])

      render(
         await TicketsPage({
            searchParams: Promise.resolve({
               q: 'ارسال',
               status: 'PENDING',
               priority: 'URGENT',
               page: '2',
            }),
         })
      )

      expect(prismaMock.ticket.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               status: 'PENDING',
               priority: 'URGENT',
               OR: expect.any(Array),
            }),
            skip: 20,
            take: 20,
         })
      )
      expect(screen.getByText('تأخیر در ارسال')).toBeInTheDocument()
      expect(
         within(screen.getByRole('table')).getByText('سارا')
      ).toBeInTheDocument()
      expect(
         within(screen.getByRole('table')).getByText(/سفارش #/)
      ).toBeInTheDocument()

      /* The pager links are the contract: whatever the arrows are labelled,
         they must carry the filters the operator is looking at. */
      const hrefs = screen
         .getAllByRole('link')
         .map((link) => link.getAttribute('href') ?? '')
         .filter((href) => href.includes('/admin/tickets'))
      expect(hrefs.some((href) => href.includes('status=PENDING'))).toBe(true)
      expect(hrefs.some((href) => href.includes('priority=URGENT'))).toBe(true)
   })

   it('renders the empty state when no ticket matches the filters', async () => {
      mockCounts([0, 0, 0, 0, 0, 0])
      prismaMock.ticket.findMany.mockResolvedValue([])

      render(
         await TicketsPage({
            searchParams: Promise.resolve({ status: 'CLOSED' }),
         })
      )

      expect(
         screen.getByText('تیکتی با این فیلترها پیدا نشد.')
      ).toBeInTheDocument()
   })

   it('renders the quieter empty state when nothing is filtered', async () => {
      mockCounts([0, 0, 0, 0, 0, 0])
      prismaMock.ticket.findMany.mockResolvedValue([])

      render(await TicketsPage({}))

      expect(screen.getByText('تیکتی ثبت نشده است.')).toBeInTheDocument()
   })

   it('shows the customer email when there is no name, and no order chip when unlinked', async () => {
      mockCounts([1, 1, 0, 0, 0, 1])
      prismaMock.ticket.findMany.mockResolvedValue([
         {
            ...ticketRow,
            customer: { name: null, email: 'only@example.com', phone: null },
            order: null,
         },
      ])

      render(await TicketsPage({}))

      expect(
         within(screen.getByRole('table')).getByText('only@example.com')
      ).toBeInTheDocument()
      expect(screen.queryByText(/سفارش/)).not.toBeInTheDocument()
   })
})

describe('the customer column', () => {
   it('falls back to the phone when there is no name or email', async () => {
      mockCounts([1, 1, 0, 0, 0, 1])
      prismaMock.ticket.findMany.mockResolvedValue([
         {
            ...ticketRow,
            priority: 'LOW' as const,
            customer: { name: null, email: null, phone: '09120000000' },
         },
      ])

      render(await TicketsPage({}))

      expect(
         within(screen.getByRole('table')).getByText('09120000000')
      ).toBeInTheDocument()
   })

   it('shows an em dash for a customer with nothing on file', async () => {
      mockCounts([1, 1, 0, 0, 0, 1])
      prismaMock.ticket.findMany.mockResolvedValue([
         {
            ...ticketRow,
            customer: { name: null, email: null, phone: null },
         },
      ])

      render(await TicketsPage({}))

      expect(
         within(screen.getByRole('table')).getByText('—')
      ).toBeInTheDocument()
   })
})

describe('the admin ticket thread page', () => {
   const thread = {
      id: 'ticket-1',
      number: 7,
      subject: 'تأخیر در ارسال',
      status: 'OPEN' as const,
      priority: 'NORMAL' as const,
      createdAt: new Date('2026-11-30T10:00:00Z'),
      lastMessageAt: new Date('2026-12-01T10:00:00Z'),
      customer: {
         id: 'user-1',
         name: 'سارا',
         email: 'sara@example.com',
         phone: '09120000000',
      },
      order: { id: 'order-1', number: 1042 },
      messages: [
         {
            id: 'm1',
            body: 'سفارشم نرسیده',
            fromStaff: false,
            createdAt: new Date('2026-11-30T10:00:00Z'),
            author: { name: 'سارا', email: 'sara@example.com' },
         },
         {
            id: 'm2',
            body: 'در حال بررسی است',
            fromStaff: true,
            createdAt: new Date('2026-11-30T11:00:00Z'),
            author: { name: 'پشتیبانی', email: null },
         },
      ],
   }

   it('renders both sides of the conversation with the customer details', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(thread)

      render(
         await AdminTicketPage({
            params: Promise.resolve({ ticketId: 'ticket-1' }),
         })
      )

      expect(prismaMock.ticket.findUnique).toHaveBeenCalledWith(
         expect.objectContaining({ where: { id: 'ticket-1' } })
      )
      expect(screen.getByText('سفارشم نرسیده')).toBeInTheDocument()
      expect(screen.getByText('در حال بررسی است')).toBeInTheDocument()
      expect(screen.getByText('sara@example.com')).toBeInTheDocument()
      expect(screen.getByText('09120000000')).toBeInTheDocument()
      expect(screen.getByText(/سفارش #/)).toBeInTheDocument()
      expect(
         screen.getByRole('button', { name: 'ارسال پاسخ' })
      ).toBeInTheDocument()
   })

   it('falls back to the email as the author when the name is missing', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue({
         ...thread,
         customer: { ...thread.customer, name: null, phone: null },
         order: null,
         messages: [
            {
               id: 'm1',
               body: 'سفارشم نرسیده',
               fromStaff: false,
               createdAt: new Date(),
               author: { name: null, email: 'anon@example.com' },
            },
         ],
      })

      render(
         await AdminTicketPage({
            params: Promise.resolve({ ticketId: 'ticket-1' }),
         })
      )

      expect(screen.getAllByText('anon@example.com').length).toBeGreaterThan(0)
      expect(screen.queryByText(/سفارش #/)).not.toBeInTheDocument()
   })

   it('answers 404 for an unknown ticket', async () => {
      prismaMock.ticket.findUnique.mockResolvedValue(null)

      await expect(
         AdminTicketPage({ params: Promise.resolve({ ticketId: 'nope' }) })
      ).rejects.toBeInstanceOf(NotFoundError)
      expect(notFound).toHaveBeenCalled()
   })
})
