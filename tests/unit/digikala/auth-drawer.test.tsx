import { AuthButton } from '@/components/layout/auth-button'
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import { MobileMenuProvider } from '@/state/MobileMenu'
import {
   act,
   fireEvent,
   render,
   screen,
   waitFor,
   within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { present } from '../support/assert'
import { stubLocation } from '../support/location'
import { routerMock } from '../support/navigation'

vi.mock('@/hooks/use-auth-policy', () => ({
   useAuthPolicy: () => ({
      policy: {
         loginEnabled: true,
         emailLoginEnabled: true,
         phoneLoginEnabled: true,
         authBlockedMessage: 'بسته',
      },
      policyFailed: false,
   }),
}))

const session = vi.hoisted<{ authenticated: boolean; pathname: string | null }>(
   () => ({
      authenticated: false,
      pathname: '/products/p1',
   })
)
vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => session,
}))
vi.mock('next/navigation', () => ({
   useRouter: () => routerMock,
   usePathname: () => session.pathname,
   // Host page filters must never select the login method or return target.
   useSearchParams: () =>
      new URLSearchParams('method=phone&next=https://evil.example'),
}))

const assign = vi.fn()
const user = () => userEvent.setup({ pointerEventsCheck: 0 })
const guestCart = JSON.stringify({ items: [{ productId: 'p1', count: 2 }] })

beforeEach(() => {
   session.authenticated = false
   session.pathname = '/products/p1'
   assign.mockClear()
   routerMock.replace.mockClear()
   routerMock.push.mockClear()
   localStorage.setItem('Cart', guestCart)
   stubLocation({
      origin: 'http://localhost',
      pathname: '/products/p1',
      search: '?color=black',
      hash: '#reviews',
      assign,
   })
})
afterEach(() => {
   vi.unstubAllGlobals()
})

async function openDrawer() {
   await user().click(screen.getByRole('link', { name: 'ورود / ثبت‌نام' }))
   return screen.findByRole('dialog', { name: 'ورود یا ثبت‌نام' })
}

async function requestCode(method: 'email' | 'phone' = 'email') {
   const dialog = await openDrawer()
   if (method === 'phone') {
      await user().click(
         within(dialog).getByRole('button', { name: 'شماره موبایل' })
      )
      await user().type(
         screen.getByPlaceholderText('+989123456789'),
         '۰۹۱۲۳۴۵۶۷۸۹'
      )
   } else {
      await user().type(
         screen.getByPlaceholderText('name@example.com'),
         'buyer@example.com'
      )
   }
   await user().click(
      screen.getByRole('button', {
         name: method === 'phone' ? 'ورود با شماره موبایل' : 'ورود با ایمیل',
      })
   )
}

it('opens a named RTL dialog without navigating, traps focus, closes with Escape and restores the trigger', async () => {
   render(<AuthButton />)
   const trigger = screen.getByRole('link', { name: 'ورود / ثبت‌نام' })
   expect(trigger).toHaveAttribute('href', '/login')
   const dialog = await openDrawer()
   expect(dialog.querySelector('[dir="rtl"]')).toBeInTheDocument()
   expect(dialog).toHaveClass('left-0', 'data-[state=open]:slide-in-from-left')
   expect(dialog).not.toHaveClass('right-0')
   expect(dialog).toContainElement(document.activeElement as HTMLElement)
   await user().tab({ shift: true })
   expect(dialog).toContainElement(document.activeElement as HTMLElement)
   await user().keyboard('{Escape}')
   await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
   })
   expect(trigger).toHaveFocus()
   expect(routerMock.replace).not.toHaveBeenCalled()
   expect(routerMock.push).not.toHaveBeenCalled()
   expect(assign).not.toHaveBeenCalled()
   expect(localStorage.getItem('Cart')).toBe(guestCart)
})

it('switches methods locally and discards contact details when closed and reopened', async () => {
   render(<AuthButton />)
   await openDrawer()
   await user().type(
      screen.getByPlaceholderText('name@example.com'),
      'private@example.com'
   )
   await user().click(screen.getByRole('button', { name: 'شماره موبایل' }))
   expect(screen.getByPlaceholderText('+989123456789')).toHaveValue('')
   await user().click(screen.getByRole('button', { name: 'ایمیل' }))
   expect(screen.getByPlaceholderText('name@example.com')).toHaveValue(
      'private@example.com'
   )
   await user().click(screen.getByRole('button', { name: 'بستن' }))
   await openDrawer()
   expect(screen.getByPlaceholderText('name@example.com')).toHaveValue('')
   expect(routerMock.replace).not.toHaveBeenCalled()
})

it.each(['email', 'phone'] as const)(
   'verifies %s with the guest cart then returns to the captured product URL',
   async (method) => {
      const fetchMock = vi.fn(() => Promise.resolve(Response.json({})))
      vi.stubGlobal('fetch', fetchMock)
      render(<AuthButton />)
      await requestCode(method)
      await screen.findByPlaceholderText('123456')
      expect(
         screen.queryByRole('button', { name: 'شماره موبایل' })
      ).not.toBeInTheDocument()
      await user().type(screen.getByPlaceholderText('123456'), '۱۲۳۴۵۶')
      await user().click(screen.getByRole('button', { name: 'تأیید و ورود' }))
      await waitFor(() => {
         expect(assign).toHaveBeenCalledWith(
            'http://localhost/products/p1?color=black#reviews'
         )
      })
      expect(fetchMock).toHaveBeenLastCalledWith(
         `/api/auth/otp/${method}/verify`,
         expect.objectContaining({
            body: JSON.stringify({
               email: method === 'email' ? 'buyer@example.com' : '',
               phone: method === 'phone' ? '09123456789' : '',
               OTP: '123456',
               cart: JSON.parse(guestCart),
            }),
         })
      )
      expect(localStorage.getItem('Cart')).toBe('{"items":[]}')
      expect(routerMock.replace).not.toHaveBeenCalled()
   }
)

it('keeps rejected verification retryable with a visible error and retains the guest cart', async () => {
   const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({}, { status: 401 }))
      .mockResolvedValueOnce(Response.json({}))
   vi.stubGlobal('fetch', fetchMock)
   render(<AuthButton />)
   await requestCode()
   await user().type(await screen.findByPlaceholderText('123456'), '123456')
   await user().click(screen.getByRole('button', { name: 'تأیید و ورود' }))
   expect(await screen.findByRole('alert')).toHaveTextContent(
      'کد تأیید پذیرفته نشد'
   )
   expect(localStorage.getItem('Cart')).toBe(guestCart)
   expect(assign).not.toHaveBeenCalled()
   await user().click(screen.getByRole('button', { name: 'تأیید و ورود' }))
   await waitFor(() => {
      expect(assign).toHaveBeenCalledTimes(1)
   })
})

it('shows request/network errors and unlocks the fields for retry', async () => {
   const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({}, { status: 429 }))
      .mockResolvedValueOnce(Response.json({}))
   vi.stubGlobal('fetch', fetchMock)
   vi.spyOn(console, 'error').mockImplementation(() => {
      /* expected offline request */
   })
   render(<AuthButton />)
   await requestCode()
   expect(await screen.findByRole('alert')).toHaveTextContent(
      'ارتباط برقرار نشد'
   )
   expect(screen.getByPlaceholderText('name@example.com')).toBeEnabled()
   await user().click(screen.getByRole('button', { name: 'ورود با ایمیل' }))
   expect(await screen.findByRole('alert')).toHaveTextContent(
      'ارسال کد انجام نشد'
   )
   await user().click(screen.getByRole('button', { name: 'ورود با ایمیل' }))
   expect(await screen.findByPlaceholderText('123456')).toBeInTheDocument()
   expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('aborts pending verification on close and ignores a late success without clearing the cart or navigating', async () => {
   let resolve!: (response: Response) => void
   const pending = new Promise<Response>((done) => {
      resolve = done
   })
   const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({}))
      .mockReturnValueOnce(pending)
   vi.stubGlobal('fetch', fetchMock)
   render(<AuthButton />)
   await requestCode()
   await user().type(await screen.findByPlaceholderText('123456'), '123456')
   await user().click(screen.getByRole('button', { name: 'تأیید و ورود' }))
   const signal = fetchMock.mock.calls[1][1].signal as AbortSignal
   expect(signal.aborted).toBe(false)
   await user().click(screen.getByRole('button', { name: 'بستن' }))
   expect(signal.aborted).toBe(true)
   await act(() => {
      resolve(Response.json({}))
      return Promise.resolve()
   })
   expect(assign).not.toHaveBeenCalled()
   expect(localStorage.getItem('Cart')).toBe(guestCart)
   await openDrawer()
   expect(screen.getByPlaceholderText('name@example.com')).toHaveValue('')
   expect(screen.queryByPlaceholderText('123456')).not.toBeInTheDocument()
})

it('does not intercept modified clicks intended for a separate login tab', () => {
   render(<AuthButton />)
   const event = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
   })
   fireEvent(screen.getByRole('link', { name: 'ورود / ثبت‌نام' }), event)
   expect(event.defaultPrevented).toBe(false)
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('cancels a pending code request on close and starts clean even if the old response arrives after reopening', async () => {
   let resolve!: (response: Response) => void
   const fetchMock = vi.fn<typeof fetch>(
      () =>
         new Promise<Response>((done) => {
            resolve = done
         })
   )
   vi.stubGlobal('fetch', fetchMock)
   render(<AuthButton />)
   await requestCode('phone')
   const signal = present(present(fetchMock.mock.calls[0][1]).signal)
   await user().keyboard('{Escape}')
   expect(signal.aborted).toBe(true)
   await openDrawer()
   await act(() => {
      resolve(Response.json({}))
      return Promise.resolve()
   })
   expect(screen.getByPlaceholderText('name@example.com')).toHaveValue('')
   expect(screen.queryByPlaceholderText('123456')).not.toBeInTheDocument()
   expect(assign).not.toHaveBeenCalled()
   expect(localStorage.getItem('Cart')).toBe(guestCart)
})

it('offers a real privacy-policy destination and closes the drawer when followed', async () => {
   render(<AuthButton />)
   const dialog = await openDrawer()
   const privacy = within(dialog).getByRole('link', {
      name: 'سیاست حریم خصوصی',
   })
   expect(privacy).toHaveAttribute('href', '/privacy')
   await user().click(privacy)
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('reloads after successful sign-in when the captured URL is already the current URL, including its fragment', async () => {
   const reload = vi.fn()
   stubLocation({
      href: 'http://localhost/products/p1?color=black#reviews',
      reload,
   })
   vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({})))
   )
   render(<AuthButton />)
   await requestCode()
   await user().type(await screen.findByPlaceholderText('123456'), '123456')
   await user().click(screen.getByRole('button', { name: 'تأیید و ورود' }))
   await waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1)
   })
   expect(assign).not.toHaveBeenCalled()
   expect(localStorage.getItem('Cart')).toBe('{"items":[]}')
})

it('opens the same left-side guest flow from mobile account and restores focus to that entry', async () => {
   session.pathname = '/products'
   render(
      <MobileMenuProvider>
         <AuthButton />
         <MobileBottomNav />
      </MobileMenuProvider>
   )
   const account = screen.getByRole('link', { name: 'حساب من' })
   expect(account).toHaveAttribute('href', '/login')
   await user().click(account)
   expect(await screen.findByRole('dialog')).toHaveClass('left-0')
   expect(screen.getByPlaceholderText('name@example.com')).toHaveValue('')
   await user().keyboard('{Escape}')
   await waitFor(() => {
      expect(account).toHaveFocus()
   })
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
   expect(routerMock.push).not.toHaveBeenCalled()
})

it('keeps the signed-in mobile account entry linked to profile', async () => {
   session.pathname = '/profile/orders'
   session.authenticated = true
   vi.stubGlobal(
      'fetch',
      vi.fn(() =>
         Promise.resolve(Response.json({ id: 'u1', cart: { items: [] } }))
      )
   )
   render(
      <MobileMenuProvider>
         <MobileBottomNav />
      </MobileMenuProvider>
   )
   await waitFor(() => {
      expect(screen.getByRole('link', { name: 'حساب من' })).toHaveAttribute(
         'href',
         '/profile'
      )
   })
   expect(screen.getByRole('link', { name: 'حساب من' })).toHaveAttribute(
      'aria-current',
      'page'
   )
   expect(screen.getByRole('link', { name: 'حساب من' })).not.toHaveAttribute(
      'aria-haspopup'
   )
})

it('ignores an email code response that arrives after closing', async () => {
   let resolve!: (response: Response) => void
   vi.stubGlobal(
      'fetch',
      vi.fn(
         () =>
            new Promise<Response>((done) => {
               resolve = done
            })
      )
   )
   render(<AuthButton />)
   await requestCode()
   await user().keyboard('{Escape}')
   await act(() => {
      resolve(Response.json({}))
      return Promise.resolve()
   })
   expect(assign).not.toHaveBeenCalled()
   expect(localStorage.getItem('Cart')).toBe(guestCart)
})

it.each(['email', 'phone'] as const)(
   'silently cancels a rejected pending %s code request',
   async (method) => {
      vi.stubGlobal(
         'fetch',
         vi.fn(
            (_url: string, init: RequestInit) =>
               new Promise<Response>((_resolve, reject) => {
                  init.signal?.addEventListener('abort', () => {
                     reject(new DOMException('Aborted', 'AbortError'))
                  })
               })
         )
      )
      const error = vi.spyOn(console, 'error').mockImplementation(() => {
         /* cancellation should not log */
      })
      render(<AuthButton />)
      await requestCode(method)
      await user().keyboard('{Escape}')
      await act(() => Promise.resolve())
      expect(error).not.toHaveBeenCalled()
      expect(assign).not.toHaveBeenCalled()
      expect(localStorage.getItem('Cart')).toBe(guestCart)
   }
)

it('silently cancels an aborted verification rejection', async () => {
   vi.stubGlobal(
      'fetch',
      vi
         .fn()
         .mockResolvedValueOnce(Response.json({}))
         .mockImplementationOnce(
            (_url: string, init: RequestInit) =>
               new Promise<Response>((_resolve, reject) => {
                  init.signal?.addEventListener('abort', () => {
                     reject(new DOMException('Aborted', 'AbortError'))
                  })
               })
         )
   )
   const error = vi.spyOn(console, 'error').mockImplementation(() => {
      /* cancellation should not log */
   })
   render(<AuthButton />)
   await requestCode()
   await user().type(await screen.findByPlaceholderText('123456'), '123456')
   await user().click(screen.getByRole('button', { name: 'تأیید و ورود' }))
   await user().keyboard('{Escape}')
   await act(() => Promise.resolve())
   expect(error).not.toHaveBeenCalled()
   expect(localStorage.getItem('Cart')).toBe(guestCart)
})

it.each([null, '/products'])(
   'renders an inactive member profile link when pathname is %s',
   async (pathname) => {
      session.pathname = pathname
      session.authenticated = true
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            Promise.resolve(Response.json({ id: 'u1', cart: { items: [] } }))
         )
      )
      render(
         <MobileMenuProvider>
            <MobileBottomNav />
         </MobileMenuProvider>
      )
      await waitFor(() => {
         expect(screen.getByRole('link', { name: 'حساب من' })).toHaveAttribute(
            'href',
            '/profile'
         )
      })
      expect(screen.getByRole('link', { name: 'حساب من' })).not.toHaveAttribute(
         'aria-current'
      )
   }
)
