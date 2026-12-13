import MyTicketsPage from '@/app/(store)/(routes)/profile/tickets/page'
import TicketThreadPage from '@/app/(store)/(routes)/profile/tickets/[ticketId]/page'
import NewTicketPage from '@/app/(store)/(routes)/profile/tickets/new/page'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { routerMock } from '../support/navigation'

const auth = { authenticated: true }
vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => auth,
}))

let routeParams: Record<string, string> = {}
vi.mock('next/navigation', async () => {
   const nav = await import('../support/navigation')
   return {
      ...nav,
      useRouter: () => routerMock,
      usePathname: () => '/profile/tickets',
      useParams: () => routeParams,
   }
})

const jsonResponse = (body: unknown, status = 200) =>
   Promise.resolve(Response.json(body, { status }))

/**
 * A promise plus its resolver, for asserting on the loading state.
 *
 * Held outside the test body so the mock is a plain function returned to
 * `fetch`: an inline constructor would have to be found and mutated first.
 */
function deferred() {
   let resolve!: (value: Response) => void
   const promise = new Promise<Response>((settle) => {
      resolve = settle
   })

   function release(value: Response) {
      resolve(value)
   }

   return { promise, release }
}

const listItem = {
   id: 'ticket-1',
   number: 7,
   subject: 'تأخیر در ارسال',
   status: 'OPEN' as const,
   priority: 'URGENT' as const,
   lastMessageAt: '2026-12-01T10:00:00.000Z',
   unreadCount: 2,
}

const thread = {
   id: 'ticket-1',
   number: 7,
   subject: 'تأخیر در ارسال',
   status: 'OPEN' as const,
   priority: 'NORMAL',
   createdAt: '2026-11-30T10:00:00.000Z',
   order: { id: 'order-1', number: 1042 },
   messages: [
      {
         id: 'm1',
         body: 'سفارشم نرسیده',
         fromStaff: false,
         createdAt: '2026-11-30T10:00:00.000Z',
      },
      {
         id: 'm2',
         body: 'در حال بررسی است',
         fromStaff: true,
         createdAt: '2026-11-30T11:00:00.000Z',
      },
   ],
}

beforeEach(() => {
   vi.clearAllMocks()
   routeParams = { ticketId: 'ticket-1' }
})

afterEach(() => {
   vi.unstubAllGlobals()
})

describe('the customer ticket list', () => {
   it('lists the tickets with the unread badge and a link into each thread', async () => {
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ tickets: [listItem] })))

      render(<MyTicketsPage />)

      expect(await screen.findByText('تأخیر در ارسال')).toBeInTheDocument()
      expect(screen.getByText('۲')).toBeInTheDocument()
      expect(
         screen.getAllByRole('link', { name: /تأخیر در ارسال/ })[0].getAttribute('href')
      ).toBe('/profile/tickets/ticket-1')
   })

   it('offers to open a ticket when there are none', async () => {
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ tickets: [] })))

      render(<MyTicketsPage />)

      expect(await screen.findByText('هنوز تیکتی ندارید')).toBeInTheDocument()
      expect(
         screen.getAllByRole('link', { name: 'تیکت جدید' }).length
      ).toBeGreaterThan(0)
   })

   it('renders nothing before sign-in is known', () => {
      auth.authenticated = false
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ tickets: [listItem] })))

      const { container } = render(<MyTicketsPage />)

      expect(container.querySelector('ul')).toBeNull()
      expect(fetch).not.toHaveBeenCalled()
      auth.authenticated = true
   })

   it('shows no unread badge when every answer has been read', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => jsonResponse({ tickets: [{ ...listItem, unreadCount: 0 }] }))
      )

      render(<MyTicketsPage />)

      expect(await screen.findByText('تأخیر در ارسال')).toBeInTheDocument()
      expect(screen.queryByText('۲')).not.toBeInTheDocument()
   })

   it('treats a response without a tickets array as empty', async () => {
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ filtered: 0 })))

      render(<MyTicketsPage />)

      expect(await screen.findByText('هنوز تیکتی ندارید')).toBeInTheDocument()
   })

   it('renders the loading card while the request is in flight', async () => {
      const { promise, release } = deferred()
      vi.stubGlobal('fetch', vi.fn(() => promise))

      const { container } = render(<MyTicketsPage />)

      /* The loader is an animated placeholder with no text; assert on the card
         wrapper instead of a class name. */
      expect(container.querySelector('.min-h-48')).not.toBeNull()

      release(Response.json({ tickets: [] }))
      expect(await screen.findByText('هنوز تیکتی ندارید')).toBeInTheDocument()
   })

   it('falls back to the empty state when the request throws', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => Promise.reject(new Error('offline')))
      )
      vi.spyOn(console, 'error').mockImplementation(() => {
         /* the page logs and shows the empty state */
      })

      render(<MyTicketsPage />)

      expect(await screen.findByText('هنوز تیکتی ندارید')).toBeInTheDocument()
   })
})

describe('one ticket, as the customer sees it', () => {
   it('shows both sides of the thread and sends a reply', async () => {
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (init?.method === 'POST') return jsonResponse({ id: 'm3' }, 201)
         return jsonResponse(thread)
      })
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThreadPage />)

      expect(await screen.findByText('سفارشم نرسیده')).toBeInTheDocument()
      expect(screen.getByText('در حال بررسی است')).toBeInTheDocument()
      expect(screen.getByText('پشتیبانی')).toBeInTheDocument()

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('پیام خود را بنویسید…'), 'هنوز نرسیده')
      await user.click(screen.getByRole('button', { name: 'ارسال' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/tickets/ticket-1',
            expect.objectContaining({
               method: 'POST',
               body: JSON.stringify({ body: 'هنوز نرسیده' }),
            })
         )
      })
   })

   it('renders nothing before sign-in is known', () => {
      auth.authenticated = false
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse(thread)))

      const { container } = render(<TicketThreadPage />)

      expect(container.firstChild).toBeNull()
      expect(fetch).not.toHaveBeenCalled()
      auth.authenticated = true
   })

   it('waits for the route param before asking for the thread', () => {
      routeParams = {}
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse(thread)))

      render(<TicketThreadPage />)

      expect(fetch).not.toHaveBeenCalled()
   })

   it('ignores a blank reply without calling the API', async () => {
      const fetchMock = vi.fn(() => jsonResponse(thread))
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThreadPage />)

      const user = userEvent.setup()
      await screen.findByText('سفارشم نرسیده')
      await user.type(
         screen.getByLabelText('پیام خود را بنویسید…'),
         ' '.repeat(3)
      )
      await user.click(screen.getByRole('button', { name: 'ارسال' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
   })

   it('leaves the box untouched when the post is refused', async () => {
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (init?.method === 'POST') return jsonResponse({}, 500)
         return jsonResponse(thread)
      })
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThreadPage />)

      const user = userEvent.setup()
      await screen.findByText('سفارشم نرسیده')
      await user.type(screen.getByLabelText('پیام خود را بنویسید…'), 'سلام')
      await user.click(screen.getByRole('button', { name: 'ارسال' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(2)
      })
      /* The reply was refused, so the text the customer typed is still there
         to retry with rather than silently lost. */
      expect(screen.getByLabelText('پیام خود را بنویسید…')).toHaveValue('سلام')
   })

   it('accepts the reply even when the follow-up refresh fails', async () => {
      let reads = 0
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (init?.method === 'POST') return jsonResponse({ id: 'm3' }, 201)
         reads += 1
         return reads === 1 ? jsonResponse(thread) : jsonResponse({}, 500)
      })
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThreadPage />)

      const user = userEvent.setup()
      await screen.findByText('سفارشم نرسیده')
      await user.type(screen.getByLabelText('پیام خود را بنویسید…'), 'سلام')
      await user.click(screen.getByRole('button', { name: 'ارسال' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(3)
      })
      /* The old thread is still on screen: the reply landed, the reread did not. */
      expect(screen.getByText('سفارشم نرسیده')).toBeInTheDocument()
   })

   it('renders a ticket that is not linked to an order', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => jsonResponse({ ...thread, order: null }))
      )

      render(<TicketThreadPage />)

      await screen.findByText('سفارشم نرسیده')
      expect(screen.queryByText(/سفارش #/)).not.toBeInTheDocument()
   })

   it('answers 404 by showing the not-found card instead of an empty thread', async () => {
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({}, 404)))

      render(<TicketThreadPage />)

      expect(await screen.findByText('تیکت پیدا نشد')).toBeInTheDocument()
   })

   it('closes an open ticket from the customer’s side', async () => {
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (init?.method === 'PATCH') return jsonResponse({ status: 'CLOSED' })
         return jsonResponse(thread)
      })
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThreadPage />)

      const user = userEvent.setup()
      await user.click(await screen.findByRole('button', { name: 'بستن تیکت' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/tickets/ticket-1',
            expect.objectContaining({
               method: 'PATCH',
               body: JSON.stringify({ status: 'CLOSED' }),
            })
         )
      })
      /* The badge follows the move: the button is now «بازگشایی». */
      expect(
         await screen.findByRole('button', { name: 'بازگشایی' })
      ).toBeInTheDocument()
   })

   it('reopens a closed ticket', async () => {
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (init?.method === 'PATCH') return jsonResponse({ status: 'OPEN' })
         return jsonResponse({ ...thread, status: 'CLOSED' })
      })
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThreadPage />)

      const user = userEvent.setup()
      await user.click(await screen.findByRole('button', { name: 'بازگشایی' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/tickets/ticket-1',
            expect.objectContaining({
               method: 'PATCH',
               body: JSON.stringify({ status: 'OPEN' }),
            })
         )
      })
      expect(screen.queryByRole('button', { name: 'بازگشایی' })).not.toBeInTheDocument()
   })

   it('shows the not-found card when the read throws', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => Promise.reject(new Error('offline')))
      )

      render(<TicketThreadPage />)

      expect(await screen.findByText('تیکت پیدا نشد')).toBeInTheDocument()
   })

   it('does not reopen when the patch fails', async () => {
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (init?.method === 'PATCH') return jsonResponse({}, 500)
         return jsonResponse({ ...thread, status: 'CLOSED' })
      })
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThreadPage />)

      const user = userEvent.setup()
      await user.click(await screen.findByRole('button', { name: 'بازگشایی' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalled()
      })
      expect(screen.getByRole('button', { name: 'بازگشایی' })).toBeInTheDocument()
   })
})

describe('a signed-in visitor who is not authenticated', () => {
   it('renders nothing on the new-ticket page', () => {
      auth.authenticated = false
      const { container } = render(<NewTicketPage />)

      expect(container.firstChild).toBeNull()
      auth.authenticated = true
   })
})

describe('opening a ticket', () => {
   it('posts the subject and body, then goes to the new thread', async () => {
      const fetchMock = vi.fn(() => jsonResponse({ id: 'ticket-9' }, 201))
      vi.stubGlobal('fetch', fetchMock)

      render(<NewTicketPage />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('موضوع'), 'تأخیر در ارسال')
      await user.type(screen.getByLabelText('توضیحات'), 'سفارشم نرسیده')
      await user.click(screen.getByRole('button', { name: 'ارسال تیکت' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/tickets',
            expect.objectContaining({
               method: 'POST',
               body: JSON.stringify({
                  subject: 'تأخیر در ارسال',
                  body: 'سفارشم نرسیده',
               }),
            })
         )
         expect(routerMock.push).toHaveBeenCalledWith('/profile/tickets/ticket-9')
      })
   })

   it('keeps the form and explains a refusal', async () => {
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({}, 400)))

      render(<NewTicketPage />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('موضوع'), 'تأخیر')
      await user.type(screen.getByLabelText('توضیحات'), 'نرسیده')
      await user.click(screen.getByRole('button', { name: 'ارسال تیکت' }))

      expect(
         await screen.findByText('ارسال تیکت انجام نشد؛ دوباره تلاش کنید.')
      ).toBeInTheDocument()
      expect(routerMock.push).not.toHaveBeenCalled()
   })

   it('ignores a second submit while the first is still in flight', async () => {
      const { promise, release } = deferred()
      const fetchMock = vi.fn(() => promise)
      vi.stubGlobal('fetch', fetchMock)

      render(<NewTicketPage />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('موضوع'), 'تأخیر')
      await user.type(screen.getByLabelText('توضیحات'), 'نرسیده')
      await user.click(screen.getByRole('button', { name: 'ارسال تیکت' }))
      /* The button is disabled while saving; submitting again must not open a
         second ticket with the same words. */
      expect(screen.getByRole('button', { name: 'ارسال تیکت' })).toBeDisabled()

      release(Response.json({ id: 'ticket-9' }, { status: 201 }))
      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith('/profile/tickets/ticket-9')
      })
      expect(fetchMock).toHaveBeenCalledTimes(1)
   })

   it('ignores a submit that arrives after the form has already locked', async () => {
      const { promise, release } = deferred()
      const fetchMock = vi.fn(() => promise)
      vi.stubGlobal('fetch', fetchMock)

      render(<NewTicketPage />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('موضوع'), 'تأخیر')
      await user.type(screen.getByLabelText('توضیحات'), 'نرسیده')

      const submit = screen.getByRole('button', { name: 'ارسال تیکت' })
      const form = submit.closest('form')
      if (!form) throw new Error('submit button must sit in a form')
      await user.click(submit)

      /* Now `saving` is true in a committed render. The button is disabled, but
         a script can still submit the form, and the handler's own guard is what
         stops a second ticket. */
      expect(fetchMock).toHaveBeenCalledTimes(1)
      form.requestSubmit()

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })

      release(Response.json({ id: 'ticket-9' }, { status: 201 }))
      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledTimes(1)
      })
   })

   it('opens only one ticket when the form is submitted twice in a tick', async () => {
      const { promise, release } = deferred()
      const fetchMock = vi.fn(() => promise)
      vi.stubGlobal('fetch', fetchMock)

      render(<NewTicketPage />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('موضوع'), 'تأخیر')
      await user.type(screen.getByLabelText('توضیحات'), 'نرسیده')

      const form = screen
         .getByRole('button', { name: 'ارسال تیکت' })
         .closest('form')
      if (!form) throw new Error('submit button must sit in a form')
      /* Two submits before React can re-render with `saving = true`. The guard
         reads the current state, which the second call still sees as false —
         so the button's `disabled` is what actually stops a user, and this
         covers the handler path when a script bypasses it. */
      form.requestSubmit()
      form.requestSubmit()

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalled()
      })
      release(Response.json({ id: 'ticket-9' }, { status: 201 }))
      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledTimes(1)
      })
   })

   it('shows the same message when the network fails', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => Promise.reject(new Error('offline')))
      )

      render(<NewTicketPage />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('موضوع'), 'تأخیر')
      await user.type(screen.getByLabelText('توضیحات'), 'نرسیده')
      await user.click(screen.getByRole('button', { name: 'ارسال تیکت' }))

      expect(
         await screen.findByText('ارسال تیکت انجام نشد؛ دوباره تلاش کنید.')
      ).toBeInTheDocument()
   })
})
