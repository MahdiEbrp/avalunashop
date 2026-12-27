import AuthenticationPage from '@/app/login/page'
import { AlreadySignedInRedirect } from '@/components/layout/already-signed-in-redirect'
import { render, screen } from '@testing-library/react'

import { stubLocation } from '../support/location'

const identityState = vi.hoisted(() => ({
   server: null as {
      customer: Record<string, unknown> | null
      admin: Record<string, unknown> | null
   } | null,
   client: null as {
      customer: Record<string, unknown> | null
      admin: Record<string, unknown> | null
   } | null,
}))

vi.mock('@/lib/auth-identity', () => ({
   getUnifiedSessionIdentity: () => Promise.resolve(identityState.server),
}))
vi.mock('@/hooks/use-session-identity', () => ({
   useSessionIdentity: () => ({ identity: identityState.client }),
}))
vi.mock('next/headers', () => ({
   cookies: () => Promise.resolve({ get: () => null }),
}))
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')
   return { ...actual, ...navigation }
})
vi.mock('@/app/login/components/user-auth-form', () => ({
   UserAuthForm: () => <div>فرم ورود مشتری</div>,
}))
vi.mock('@/components/ui/theme-picker', () => ({
   ThemePicker: () => null,
}))

const admin = {
   id: 'admin-1',
   name: 'مدیر نمونه',
   email: 'admin@example.com',
   phone: null,
   isCustomer: false,
   roles: ['owner'],
}
const customer = {
   id: 'customer-1',
   name: 'مشتری نمونه',
   email: 'buyer@example.com',
   phone: null,
   isCustomer: true,
   roles: [],
}

const assignMock = vi.fn()

beforeEach(() => {
   identityState.server = null
   identityState.client = null
   assignMock.mockClear()
   stubLocation({ origin: 'http://localhost', assign: assignMock })
})

it('lets an admin-only session sign in as a customer for checkout', async () => {
   identityState.server = { customer: null, admin }
   identityState.client = { customer: null, admin }

   render(
      await AuthenticationPage({
         searchParams: Promise.resolve({ next: '/checkout' }),
      })
   )

   expect(screen.getByText('فرم ورود مشتری')).toBeInTheDocument()
   expect(screen.getByText(/با حساب مدیریت وارد شده‌اید/)).toBeInTheDocument()
   expect(
      screen.getByRole('link', { name: 'رفتن به پنل مدیریت' })
   ).toHaveAttribute('href', '/admin')
   expect(assignMock).not.toHaveBeenCalled()
})

it.each([undefined, '//evil.example/checkout', '/admin', '/login'])(
   'still sends an admin-only session to the panel for next=%s',
   async (next) => {
      identityState.server = { customer: null, admin }

      await expect(
         AuthenticationPage({
            searchParams: Promise.resolve({ next }),
         })
      ).rejects.toThrow('NEXT_REDIRECT:/admin')
   }
)

it('honours checkout when a customer session already exists', async () => {
   identityState.server = { customer, admin }

   await expect(
      AuthenticationPage({
         searchParams: Promise.resolve({ next: '/checkout' }),
      })
   ).rejects.toThrow('NEXT_REDIRECT:/checkout')
})

it('does not bounce a customer back to the login page', async () => {
   identityState.server = { customer, admin: null }

   await expect(
      AuthenticationPage({
         searchParams: Promise.resolve({ next: '/login' }),
      })
   ).rejects.toThrow('NEXT_REDIRECT:/profile')
})

it('keeps an expired-access admin on the form after client refresh', () => {
   identityState.client = { customer: null, admin }

   render(
      <AlreadySignedInRedirect
         mode="storefront"
         nextPath="/checkout"
         allowAdminCustomerSignIn
      />
   )

   expect(screen.getByText(/با حساب مدیریت وارد شده‌اید/)).toBeInTheDocument()
   expect(assignMock).not.toHaveBeenCalled()
})

it('redirects an expired-access admin without an explicit return path', () => {
   identityState.client = { customer: null, admin }

   render(<AlreadySignedInRedirect mode="storefront" nextPath="/profile" />)

   expect(assignMock).toHaveBeenCalledWith('http://localhost/admin')
})
