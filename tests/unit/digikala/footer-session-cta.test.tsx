import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const session = vi.hoisted(() => ({
   authenticated: false,
   customerAuthenticated: false,
   adminAuthenticated: false,
   anyAuthenticated: false,
}))
const routerPush = vi.hoisted(() => vi.fn())

vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => session,
}))
vi.mock('next/navigation', () => ({
   useRouter: () => ({ push: routerPush }),
}))

const adminUser = {
   id: 'admin-1',
   name: 'مدیر نمونه',
   email: 'admin@example.com',
   phone: null,
   isCustomer: false,
   roles: ['owner'],
}
const customerUser = {
   id: 'customer-1',
   name: 'مشتری نمونه',
   email: 'buyer@example.com',
   phone: null,
   isCustomer: true,
   roles: [],
}

/* Fresh module per render: use-session-identity caches the identity
   promise by marker pair, and these cases reuse the same pairs with
   different server answers (live vs stale). */
async function renderFooterCta() {
   vi.resetModules()
   const { NewsletterForm } =
      await import('@/components/layout/newsletter-form')
   return render(<NewsletterForm />)
}

function stubIdentity(identity: object) {
   vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
         Promise.resolve(
            url === '/api/auth/session'
               ? Response.json(identity)
               : Response.json({ status: 'success' })
         )
      )
   )
}

beforeEach(() => {
   session.authenticated = false
   session.customerAuthenticated = false
   session.adminAuthenticated = false
   session.anyAuthenticated = false
   routerPush.mockClear()
})

afterEach(() => {
   vi.unstubAllGlobals()
})

it('shows «ورود و عضویت» to guests and routes to login', async () => {
   await renderFooterCta()

   expect(
      screen.queryByRole('link', { name: 'پنل مدیریت' })
   ).not.toBeInTheDocument()
   expect(
      screen.queryByRole('link', { name: 'حساب من' })
   ).not.toBeInTheDocument()
   await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'ورود و عضویت' }))
   expect(routerPush).toHaveBeenCalledWith('/login')
})

it('shows «پنل مدیریت» instead of login for an admin-only session', async () => {
   session.adminAuthenticated = true
   session.anyAuthenticated = true
   stubIdentity({ customer: null, admin: adminUser })

   await renderFooterCta()

   expect(
      await screen.findByRole('link', { name: 'پنل مدیریت' })
   ).toHaveAttribute('href', '/admin')
   expect(
      screen.queryByRole('button', { name: 'ورود و عضویت' })
   ).not.toBeInTheDocument()
   expect(
      screen.queryByRole('button', { name: 'عضویت در خبرنامه' })
   ).not.toBeInTheDocument()
})

it('shows «حساب من» and keeps subscribing for a customer session', async () => {
   session.authenticated = true
   session.customerAuthenticated = true
   session.anyAuthenticated = true
   stubIdentity({ customer: customerUser, admin: null })

   await renderFooterCta()

   expect(await screen.findByRole('link', { name: 'حساب من' })).toHaveAttribute(
      'href',
      '/profile'
   )
   expect(
      screen.queryByRole('button', { name: 'ورود و عضویت' })
   ).not.toBeInTheDocument()
   await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'عضویت در خبرنامه' }))
   expect(await screen.findByRole('status')).toHaveTextContent(
      'عضویت شما در خبرنامه ثبت شد.'
   )
})

it('prefers the panel entry and keeps subscribing with both sessions', async () => {
   session.authenticated = true
   session.customerAuthenticated = true
   session.adminAuthenticated = true
   session.anyAuthenticated = true
   stubIdentity({ customer: customerUser, admin: adminUser })

   await renderFooterCta()

   expect(
      await screen.findByRole('link', { name: 'پنل مدیریت' })
   ).toHaveAttribute('href', '/admin')
   expect(
      screen.getByRole('button', { name: 'عضویت در خبرنامه' })
   ).toBeInTheDocument()
   expect(
      screen.queryByRole('button', { name: 'ورود و عضویت' })
   ).not.toBeInTheDocument()
})

it('falls back to the guest entry when the server says markers are stale', async () => {
   session.adminAuthenticated = true
   session.anyAuthenticated = true
   stubIdentity({ customer: null, admin: null })

   await renderFooterCta()

   expect(
      await screen.findByRole('button', { name: 'ورود و عضویت' })
   ).toBeInTheDocument()
   expect(
      screen.queryByRole('link', { name: 'پنل مدیریت' })
   ).not.toBeInTheDocument()
})
