import {
   type TicketRow,
   TicketsTable,
} from '@/app/admin/(dashboard)/tickets/components/table'
import { render, screen, within } from '@testing-library/react'

const translate = (key: string) => key
vi.mock('next-intl', async (importOriginal) => ({
   ...(await importOriginal<typeof import('next-intl')>()),
   useTranslations: () => translate,
}))

const tickets: TicketRow[] = [
   {
      id: 'ticket-1',
      number: 42,
      subject: 'پیگیری سفارش',
      status: 'OPEN',
      priority: 'HIGH',
      lastMessageAt: new Date('2025-01-02T12:00:00Z'),
      createdAt: new Date('2025-01-01T12:00:00Z'),
      customer: { name: 'مشتری', email: null, phone: null },
      order: { number: 7 },
      _count: { messages: 2 },
   },
   {
      id: 'ticket-2',
      number: 43,
      subject: 'سؤال کالا',
      status: 'CLOSED',
      priority: 'LOW',
      lastMessageAt: new Date('2025-01-03T12:00:00Z'),
      createdAt: new Date('2025-01-02T12:00:00Z'),
      customer: { name: null, email: 'guest@example.test', phone: null },
      order: null,
      _count: { messages: 1 },
   },
]

it('shows a desktop table and mobile cards with status, subject and 44px actions', () => {
   const { container } = render(
      <TicketsTable tickets={tickets} hasActiveFilters={false} />
   )
   const table = screen.getByRole('table')
   expect(table.parentElement?.parentElement).toHaveClass('hidden', 'md:block')
   expect(within(table).getByText('پیگیری سفارش')).toBeInTheDocument()
   const cards = container.querySelector('ul[class~="md:hidden"]')
   expect(cards?.children).toHaveLength(2)
   expect(
      within(cards as HTMLElement).getByRole('link', { name: /پیگیری سفارش/ })
   ).toHaveAttribute('href', '/admin/tickets/ticket-1')
   expect(
      within(cards as HTMLElement).getAllByRole('link', {
         name: /openTicket/,
      })[0]
   ).toHaveClass('max-md:min-h-11')
   expect(cards).toHaveTextContent('guest@example.test')
   expect(cards).toHaveTextContent('statusOPEN')
})
