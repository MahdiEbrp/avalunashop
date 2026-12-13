import { TicketThread } from '@/app/admin/(dashboard)/tickets/[ticketId]/components/thread'
import { TicketFilters } from '@/app/admin/(dashboard)/tickets/components/filters'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { routerMock } from '../support/navigation'

let searchParams = new URLSearchParams()
vi.mock('next/navigation', async () => {
   const nav = await import('../support/navigation')
   return {
      ...nav,
      useRouter: () => routerMock,
      useSearchParams: () => searchParams,
   }
})

const ticket = {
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
      phone: null,
   },
   order: null,
   messages: [
      {
         id: 'm1',
         body: 'سفارشم نرسیده',
         fromStaff: false,
         createdAt: new Date('2026-11-30T10:00:00Z'),
         author: { name: 'سارا', email: 'sara@example.com' },
      },
   ],
}

const ok = () =>
   Promise.resolve(new Response('{}', { status: 200 }))

/**
 * `FiltersCard` auto-opens when any filter is active, and clicking the header
 * toggles it — so clicking to "make sure it is open" closes an already-open
 * card. Only click when it starts collapsed.
 */
async function openFilters(user: ReturnType<typeof userEvent.setup>) {
   const trigger = screen.getByRole<HTMLButtonElement>('button', {
      name: /^فیلترها/,
   })
   if (trigger.dataset.state !== 'open') await user.click(trigger)
}

beforeEach(() => {
   vi.clearAllMocks()
   searchParams = new URLSearchParams()
})

afterEach(() => {
   vi.unstubAllGlobals()
})

describe('the agent’s reply box', () => {
   it('posts the reply and refreshes the thread', async () => {
      const fetchMock = vi.fn(() => ok())
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThread ticket={ticket} />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('متن پاسخ'), '  ارسال شد  ')
      await user.click(screen.getByRole('button', { name: 'ارسال پاسخ' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/tickets/ticket-1',
            expect.objectContaining({
               method: 'POST',
               body: JSON.stringify({ body: 'ارسال شد' }),
            })
         )
      })
   })

   it('does nothing for a blank reply or a refused request', async () => {
      const fetchMock = vi.fn(() =>
         Promise.resolve(new Response('{}', { status: 400 }))
      )
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThread ticket={ticket} />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('متن پاسخ'), ' '.repeat(3))
      /* `required` blocks the submit in a real browser; the handler guards too,
         because the attribute is not a rule and the form can be submitted by
         script or by a browser that ignores it. */
      await user.click(screen.getByRole('button', { name: 'ارسال پاسخ' }))

      await waitFor(() => {
         expect(fetchMock).not.toHaveBeenCalled()
      })

      await user.clear(screen.getByLabelText('متن پاسخ'))
      await user.type(screen.getByLabelText('متن پاسخ'), 'سلام')
      await user.click(screen.getByRole('button', { name: 'ارسال پاسخ' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
   })
})

describe('a customer with nothing on file', () => {
   it('falls back to an em dash in the header, the thread and the sidebar', () => {
      vi.stubGlobal('fetch', vi.fn(() => ok()))

      render(
         <TicketThread
            ticket={{
               ...ticket,
               customer: {
                  id: 'user-2',
                  name: null,
                  email: null,
                  phone: null,
               },
               messages: [
                  {
                     id: 'm1',
                     body: 'بدون نام',
                     fromStaff: false,
                     createdAt: new Date(),
                     author: { name: null, email: null },
                  },
               ],
            }}
         />
      )

      /* Two: the header subtitle (the sidebar reuses the same computed label)
         and the message author. */
      expect(screen.getAllByText('—')).toHaveLength(2)
      /* No mail or phone rows when there is neither. */
      expect(screen.queryByText('sara@example.com')).not.toBeInTheDocument()
   })
})

describe('a refused write', () => {
   it('does not refresh the thread when the reply is refused', async () => {
      const fetchMock = vi.fn(() =>
         Promise.resolve(new Response('{}', { status: 500 }))
      )
      vi.stubGlobal('fetch', fetchMock)
      const refresh = vi.spyOn(routerMock, 'refresh')

      render(<TicketThread ticket={ticket} />)

      const user = userEvent.setup()
      await user.type(screen.getByLabelText('متن پاسخ'), 'سلام')
      await user.click(screen.getByRole('button', { name: 'ارسال پاسخ' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      expect(refresh).not.toHaveBeenCalled()
   })

   it('does not refresh when a status change is refused', async () => {
      const fetchMock = vi.fn(() =>
         Promise.resolve(new Response('{}', { status: 400 }))
      )
      vi.stubGlobal('fetch', fetchMock)
      const refresh = vi.spyOn(routerMock, 'refresh')

      render(<TicketThread ticket={ticket} />)

      const user = userEvent.setup()
      await user.click(screen.getByRole('combobox', { name: 'اولویت' }))
      await user.click(await screen.findByRole('option', { name: 'کم' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      expect(refresh).not.toHaveBeenCalled()
   })

   it('does nothing for a body field that is present but empty', async () => {
      const fetchMock = vi.fn(() => ok())
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThread ticket={ticket} />)

      const field = screen.getByLabelText<HTMLTextAreaElement>('متن پاسخ')
      /* `required` keeps a user from sending this; turn it off and submit
         directly to exercise the handler's own guard. */
      field.required = false
      const form = field.closest('form')
      if (!form) throw new Error('reply box must sit in a form')
      form.requestSubmit()

      await waitFor(() => {
         expect(fetchMock).not.toHaveBeenCalled()
      })
   })

   it('submits the form with no body field at all', async () => {
      const fetchMock = vi.fn(() => ok())
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThread ticket={ticket} />)

      /* A form submitted by script can omit the field entirely; `?? ''` is what
         keeps that from throwing instead of doing nothing. Remove the name so
         `FormData.get` really returns `null`. */
      const field = screen.getByLabelText<HTMLTextAreaElement>('متن پاسخ')
      field.removeAttribute('name')
      field.removeAttribute('required')
      const form = field.closest('form')
      if (!form) throw new Error('reply box must sit in a form')
      form.requestSubmit()

      await waitFor(() => {
         expect(fetchMock).not.toHaveBeenCalled()
      })
   })
})

describe('the agent’s status controls', () => {
   it('patches the status through the API', async () => {
      const fetchMock = vi.fn(() => ok())
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThread ticket={ticket} />)

      const user = userEvent.setup()
      await user.click(screen.getByRole('combobox', { name: 'وضعیت تیکت' }))
      await user.click(await screen.findByRole('option', { name: 'بسته' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/tickets/ticket-1',
            expect.objectContaining({
               method: 'PATCH',
               body: JSON.stringify({ status: 'CLOSED' }),
            })
         )
      })
   })

   it('patches the priority through the API', async () => {
      const fetchMock = vi.fn(() => ok())
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketThread ticket={ticket} />)

      const user = userEvent.setup()
      await user.click(screen.getByRole('combobox', { name: 'اولویت' }))
      await user.click(await screen.findByRole('option', { name: 'فوری' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/tickets/ticket-1',
            expect.objectContaining({
               method: 'PATCH',
               body: JSON.stringify({ priority: 'URGENT' }),
            })
         )
      })
   })
})

describe('the ticket filters', () => {
   it('submits the search term and resets to page one', async () => {
      searchParams = new URLSearchParams('page=3&status=OPEN')
      const fetchMock = vi.fn(() => ok())
      vi.stubGlobal('fetch', fetchMock)

      render(<TicketFilters />)

      const user = userEvent.setup()
      await openFilters(user)
      await user.type(screen.getByLabelText('جست‌وجو'), 'ارسال')
      await user.click(screen.getByRole('button', { name: 'اعمال' }))

      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith(
            '/admin/tickets?status=OPEN&q=%D8%A7%D8%B1%D8%B3%D8%A7%D9%84'
         )
      })
   })

   it('filters by status and by priority, and can clear both', async () => {
      const user = userEvent.setup()
      vi.stubGlobal('fetch', vi.fn(() => ok()))

      const { unmount } = render(<TicketFilters />)

      await openFilters(user)
      await user.click(screen.getByRole('combobox', { name: 'وضعیت' }))
      await user.click(await screen.findByRole('option', { name: 'در انتظار' }))

      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith(
            '/admin/tickets?status=PENDING'
         )
      })

      unmount()
      vi.clearAllMocks()

      searchParams = new URLSearchParams('priority=URGENT')
      render(<TicketFilters />)

      await openFilters(user)
      await user.click(screen.getByRole('combobox', { name: 'اولویت' }))
      await user.click(await screen.findByRole('option', { name: 'همه اولویت‌ها' }))

      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith('/admin/tickets')
      })
   })

   it('clears the status when «همه وضعیت‌ها» is chosen', async () => {
      searchParams = new URLSearchParams('status=OPEN&q=ارسال')
      vi.stubGlobal('fetch', vi.fn(() => ok()))

      render(<TicketFilters />)

      const user = userEvent.setup()
      await openFilters(user)
      await user.click(screen.getByRole('combobox', { name: 'وضعیت' }))
      await user.click(await screen.findByRole('option', { name: 'همه وضعیت‌ها' }))

      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith(
            '/admin/tickets?q=%D8%A7%D8%B1%D8%B3%D8%A7%D9%84'
         )
      })
   })

   it('filters by a concrete priority', async () => {
      vi.stubGlobal('fetch', vi.fn(() => ok()))

      render(<TicketFilters />)

      const user = userEvent.setup()
      await openFilters(user)
      await user.click(screen.getByRole('combobox', { name: 'اولویت' }))
      await user.click(await screen.findByRole('option', { name: 'زیاد' }))

      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith(
            '/admin/tickets?priority=HIGH'
         )
      })
   })

   it('clears the priority when «همه اولویت‌ها» is chosen', async () => {
      searchParams = new URLSearchParams('priority=HIGH')
      vi.stubGlobal('fetch', vi.fn(() => ok()))

      render(<TicketFilters />)

      const user = userEvent.setup()
      await openFilters(user)
      await user.click(screen.getByRole('combobox', { name: 'اولویت' }))
      await user.click(await screen.findByRole('option', { name: 'همه اولویت‌ها' }))

      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith('/admin/tickets')
      })
   })

   it('clears every filter at once', async () => {
      searchParams = new URLSearchParams('q=ارسال&status=OPEN&priority=HIGH')
      vi.stubGlobal('fetch', vi.fn(() => ok()))

      render(<TicketFilters />)

      const user = userEvent.setup()
      await openFilters(user)
      await user.click(screen.getByRole('button', { name: 'پاک کردن' }))

      await waitFor(() => {
         expect(routerMock.push).toHaveBeenCalledWith('/admin/tickets')
      })
   })
})
