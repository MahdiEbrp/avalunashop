/**
 * The username + password method on the storefront login form: it appears
 * only while the panel leaves the door open, it is the whole form when both
 * OTP doors are closed, and registration is a mode of the same form.
 */
import { UserAuthForm } from '@/app/login/components/user-auth-form'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { stubLocation } from '../support/location'
import { routerMock } from '../support/navigation'

const state = vi.hoisted<{
   policy: Record<string, unknown> | null
   policyFailed: boolean
}>(() => ({ policy: null, policyFailed: false }))
vi.mock('@/hooks/use-auth-policy', () => ({ useAuthPolicy: () => state }))

const params = new URLSearchParams()
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   return {
      ...actual,
      useRouter: () => routerMock,
      usePathname: () => '/login',
      useSearchParams: () => params,
   }
})

const OPEN = {
   loginEnabled: true,
   signupEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   usernameLoginEnabled: true,
   authBlockedMessage: 'بسته',
}

const assignMock = vi.fn()
const user = () => userEvent.setup({ pointerEventsCheck: 0 })

function setMethod(method: string | null) {
   for (const key of new Set(params.keys())) params.delete(key)
   if (method !== null) params.set('method', method)
}

beforeEach(() => {
   state.policy = { ...OPEN }
   state.policyFailed = false
   setMethod(null)
   routerMock.replace.mockClear()
   assignMock.mockClear()
   localStorage.clear()
   stubLocation({
      origin: 'http://localhost',
      assign: assignMock,
      reload: vi.fn(),
   })
})

afterEach(() => {
   vi.unstubAllGlobals()
   vi.restoreAllMocks()
})

it('renders the username form for method=username', () => {
   setMethod('username')
   render(<UserAuthForm />)

   expect(screen.getByLabelText('نام کاربری')).toBeInTheDocument()
   expect(screen.getByLabelText('رمز عبور')).toBeInTheDocument()
   expect(
      screen.getByRole('button', { name: 'ورود با نام کاربری' })
   ).toBeDisabled()
   expect(
      screen.getByRole('button', { name: /ثبت‌نام با نام کاربری/ })
   ).toBeInTheDocument()
})

it('offers the username door next to email and phone', async () => {
   render(<UserAuthForm />)

   await user().click(screen.getByRole('button', { name: 'نام کاربری' }))

   expect(routerMock.replace).toHaveBeenCalledWith('/login?method=username', {
      scroll: false,
   })
})

it('hides the username door when the panel switches it off', () => {
   state.policy = { ...OPEN, usernameLoginEnabled: false }
   setMethod('username')
   render(<UserAuthForm />)

   expect(screen.queryByLabelText('نام کاربری')).not.toBeInTheDocument()
   expect(
      screen.queryByRole('button', { name: 'نام کاربری' })
   ).not.toBeInTheDocument()
   /* Falls back to the first open door instead of a dead form. */
   expect(
      screen.getByRole('button', { name: 'ورود با ایمیل' })
   ).toBeInTheDocument()
})

it('still works when both OTP doors are closed but username is open', () => {
   state.policy = {
      ...OPEN,
      emailLoginEnabled: false,
      phoneLoginEnabled: false,
   }
   render(<UserAuthForm />)

   expect(screen.queryByRole('alert')).not.toBeInTheDocument()
   expect(screen.getByLabelText('نام کاربری')).toBeInTheDocument()
})

it('posts the login with the guest cart and follows next', async () => {
   const fetchMock = vi.fn(() =>
      Promise.resolve(new Response('{}', { status: 200 }))
   )
   vi.stubGlobal('fetch', fetchMock)
   setMethod('username')
   params.set('next', '/checkout')
   render(<UserAuthForm />)

   await user().type(screen.getByLabelText('نام کاربری'), 'Sara.Shop')
   await user().type(
      screen.getByLabelText('رمز عبور'),
      'a long customer password'
   )
   await user().click(
      screen.getByRole('button', { name: 'ورود با نام کاربری' })
   )

   await waitFor(() => {
      expect(assignMock).toHaveBeenCalledWith('http://localhost/checkout')
   })
   expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/password/login',
      expect.objectContaining({
         method: 'POST',
         body: JSON.stringify({
            username: 'sara.shop',
            password: 'a long customer password',
            cart: { items: [] },
         }),
      })
   )
})

it('shows the Persian invalid-credentials error on 401', async () => {
   vi.stubGlobal(
      'fetch',
      vi.fn(() =>
         Promise.resolve(
            Response.json({ message: 'INVALID CREDENTIALS' }, { status: 401 })
         )
      )
   )
   setMethod('username')
   render(<UserAuthForm />)

   await user().type(screen.getByLabelText('نام کاربری'), 'sara.shop')
   await user().type(screen.getByLabelText('رمز عبور'), 'wrong password here')
   await user().click(
      screen.getByRole('button', { name: 'ورود با نام کاربری' })
   )

   expect(await screen.findByRole('alert')).toHaveTextContent(
      'نام کاربری یا رمز عبور درست نیست.'
   )
})

it('registers from the same form with confirm + optional name', async () => {
   const fetchMock = vi.fn((_input: string, _init?: RequestInit) =>
      Promise.resolve(new Response('{}', { status: 200 }))
   )
   vi.stubGlobal('fetch', fetchMock)
   setMethod('username')
   render(<UserAuthForm />)

   await user().click(
      screen.getByRole('button', { name: /ثبت‌نام با نام کاربری/ })
   )
   await user().type(screen.getByLabelText('نام کاربری'), 'sara.shop')
   await user().type(screen.getByLabelText('نام (اختیاری)'), 'سارا')
   await user().type(
      screen.getByLabelText('رمز عبور'),
      'a long customer password'
   )
   await user().type(
      screen.getByLabelText('تکرار رمز عبور'),
      'a long customer password'
   )
   await user().click(screen.getByRole('button', { name: 'ساخت حساب و ورود' }))

   await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
         '/api/auth/password/register',
         expect.objectContaining({ method: 'POST' })
      )
   })
   const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)
   expect(body).toMatchObject({
      username: 'sara.shop',
      name: 'سارا',
      confirmPassword: 'a long customer password',
   })
})

it('hides registration when signup is off', () => {
   state.policy = { ...OPEN, signupEnabled: false }
   setMethod('username')
   render(<UserAuthForm />)

   expect(
      screen.queryByRole('button', { name: /ثبت‌نام با نام کاربری/ })
   ).not.toBeInTheDocument()
})

it('shows no red validation on untouched empty username field', async () => {
   setMethod('username')
   render(<UserAuthForm />)

   expect(screen.queryByText(/نام کاربری باید ۳ تا ۳۲/)).not.toBeInTheDocument()

   const actor = user()
   await actor.type(screen.getByLabelText('نام کاربری'), 'ab')
   await actor.tab()
   expect(screen.getByText(/نام کاربری باید ۳ تا ۳۲/)).toBeInTheDocument()
})
