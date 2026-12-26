import { AuthButton } from '@/components/layout/auth-button'
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import { MobileMenuProvider } from '@/state/MobileMenu'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { stubLocation } from '../support/location'

const session = vi.hoisted(() => ({
   authenticated: false,
   customerAuthenticated: false,
   adminAuthenticated: false,
   anyAuthenticated: false,
}))

vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => session,
}))
vi.mock('next/navigation', () => ({
   usePathname: () => '/products',
   useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
   useSearchParams: () => new URLSearchParams(),
}))

const sellerIdentity = {
   customer: null,
   admin: {
      id: 'seller-1',
      name: 'فروشنده نمونه',
      email: 'seller@example.com',
      phone: null,
      isCustomer: false,
      roles: ['seller'],
   },
}

const bothIdentity = {
   customer: {
      id: 'customer-1',
      name: 'مشتری نمونه',
      email: 'buyer@example.com',
      phone: null,
      isCustomer: true,
      roles: [],
   },
   admin: sellerIdentity.admin,
}

beforeEach(() => {
   session.authenticated = false
   session.customerAuthenticated = false
   session.adminAuthenticated = false
   session.anyAuthenticated = false
})

afterEach(() => {
   vi.unstubAllGlobals()
})

it('shows the seller account and panel entry instead of login in the storefront header', async () => {
   session.adminAuthenticated = true
   session.anyAuthenticated = true
   vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json(sellerIdentity)))
   )

   render(<AuthButton />)

   expect(
      screen.queryByRole('link', { name: 'ورود / ثبت‌نام' })
   ).not.toBeInTheDocument()
   const account = await screen.findByRole('button', { name: 'حساب من' })
   await waitFor(() => {
      expect(account).toHaveTextContent('فروشنده نمونه')
   })

   await userEvent.setup({ pointerEventsCheck: 0 }).click(account)

   expect(screen.getByText('فروشنده')).toBeInTheDocument()
   expect(screen.getByRole('menuitem', { name: 'پنل مدیریت' }).closest('a')).toHaveAttribute(
      'href',
      '/admin'
   )
   expect(
      screen.queryByRole('menuitem', { name: 'سفارش‌های من' })
   ).not.toBeInTheDocument()
   expect(
      screen.getByRole('menuitem', { name: 'خروج از حساب' })
   ).toBeInTheDocument()
})

it('keeps both logouts separate when both sessions are live', async () => {
   session.authenticated = true
   session.customerAuthenticated = true
   session.adminAuthenticated = true
   session.anyAuthenticated = true
   const fetchMock = vi.fn((url: string) =>
      Promise.resolve(
         url === '/api/auth/session'
            ? Response.json(bothIdentity)
            : Response.json({ status: 'success' })
      )
   )
   vi.stubGlobal('fetch', fetchMock)
   const reload = vi.fn()
   stubLocation({ reload })

   render(<AuthButton />)
   const account = await screen.findByRole('button', { name: 'حساب من' })
   await waitFor(() => {
      expect(account).toHaveTextContent('فروشنده نمونه')
   })
   const user = userEvent.setup({ pointerEventsCheck: 0 })
   await user.click(account)

   expect(
      screen.getByRole('menuitem', { name: 'پنل مدیریت' })
   ).toBeInTheDocument()
   expect(
      screen.getByRole('menuitem', { name: 'سفارش‌های من' })
   ).toBeInTheDocument()

   await user.click(
      screen.getByRole('menuitem', { name: 'خروج از پنل مدیریت' })
   )
   await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
         '/api/admin/auth/logout',
         expect.objectContaining({ method: 'POST' })
      )
   })
   expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.anything()
   )
   expect(reload).toHaveBeenCalled()
})

it('sends the mobile account tab to the panel for an admin-only session', async () => {
   session.adminAuthenticated = true
   session.anyAuthenticated = true
   vi.stubGlobal(
      'fetch',
      vi.fn(() =>
         Promise.resolve(Response.json({ id: 'seller-1', cart: { items: [] } }))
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
         '/admin'
      )
   })
})
