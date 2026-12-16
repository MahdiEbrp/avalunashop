import { AuthButton } from '@/components/layout/auth-button'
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

vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => ({ authenticated: false }),
}))
vi.mock('next/navigation', () => ({
   useRouter: () => routerMock,
   usePathname: () => '/products/p1',
   // Host page filters must never select the login method or return target.
   useSearchParams: () =>
      new URLSearchParams('method=phone&next=https://evil.example'),
}))

const assign = vi.fn()
const user = () => userEvent.setup({ pointerEventsCheck: 0 })
const guestCart = JSON.stringify({ items: [{ productId: 'p1', count: 2 }] })

beforeEach(() => {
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
