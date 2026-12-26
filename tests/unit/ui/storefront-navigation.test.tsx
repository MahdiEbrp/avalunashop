import { ContentProvider } from '@/components/content/content-provider'
import { MainNavLinks } from '@/components/layout/main-nav-links'
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import { MobileCategoryDrawer } from '@/components/layout/mobile-category-drawer'
import { defaultContent } from '@/lib/content-schema'
import { fireEvent, render, screen } from '@testing-library/react'

const navState = vi.hoisted(() => ({
   pathname: '/',
   authenticated: false,
   isOpen: false,
   toggle: vi.fn(),
   close: vi.fn(),
   items: [] as { quantity: number }[],
   translate: (key: string) => key,
}))
vi.mock('next/navigation', () => ({ usePathname: () => navState.pathname }))
vi.mock('next-intl', async (importOriginal) => ({
   ...(await importOriginal<typeof import('next-intl')>()),
   useTranslations() {
      return navState.translate
   },
}))
vi.mock('next/link', () => ({
   default: ({ href, children, ...props }: React.ComponentProps<'a'>) => (
      <a href={href} {...props}>
         {children}
      </a>
   ),
}))
vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => ({ authenticated: navState.authenticated }),
}))
vi.mock('@/state/MobileMenu', () => ({
   useMobileMenu: () => ({
      isOpen: navState.isOpen,
      toggle: navState.toggle,
      close: navState.close,
   }),
}))
vi.mock('@/state/Cart', () => ({
   CartContextProvider: ({ children }: React.PropsWithChildren) => children,
   useCartContext: () => ({ cart: { items: navState.items } }),
}))
vi.mock('@/components/layout/auth-drawer', () => ({
   GuestAuthButton: ({
      navigation,
      className,
   }: {
      navigation: boolean
      className: string
   }) => (
      <button type="button" className={className} data-navigation={navigation}>
         guest auth
      </button>
   ),
}))
vi.mock('@/components/ui/drawer', () => ({
   Drawer: ({
      isOpen,
      children,
      title,
   }: React.PropsWithChildren<{ isOpen: boolean; title: string }>) =>
      isOpen ? <aside aria-label={title}>{children}</aside> : null,
}))

describe('owner-managed storefront navigation placements', () => {
   beforeEach(() => {
      navState.pathname = '/'
      navState.authenticated = false
      navState.isOpen = false
      navState.items = []
      navState.toggle.mockClear()
      navState.close.mockClear()
   })
   it('renders configured header links', () => {
      render(
         <ContentProvider
            document={{ revision: 'nav', content: defaultContent }}
         >
            <MainNavLinks />
         </ContentProvider>
      )
      expect(
         screen.getByRole('link', { name: 'شگفت‌انگیزها' })
      ).toHaveAttribute('href', '/#amazing-offers')
   })
   it('renders guest account action, cart quantity and toggles the category drawer from mobile nav', () => {
      navState.items = [
         { count: 2, product: { title: 'Item', price: 10 } },
         { count: 1, product: { title: 'Other', price: 20 } },
      ] as never
      render(
         <ContentProvider
            document={{ revision: 'nav', content: defaultContent }}
         >
            <MobileBottomNav />
         </ContentProvider>
      )
      expect(screen.getByText('guest auth')).toHaveAttribute(
         'data-navigation',
         'true'
      )
      expect(screen.getByText('۳')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'دسته‌بندی' }))
      expect(navState.toggle).toHaveBeenCalledOnce()
      expect(screen.getByRole('link', { name: /سبد خرید/ })).toHaveAttribute(
         'href',
         '/cart'
      )
   })
   it('uses profile routing for authenticated users and hides on product pages', () => {
      navState.authenticated = true
      const view = render(
         <ContentProvider
            document={{ revision: 'nav', content: defaultContent }}
         >
            <MobileBottomNav />
         </ContentProvider>
      )
      expect(screen.getByRole('link', { name: 'حساب من' })).toHaveAttribute(
         'href',
         '/profile'
      )
      navState.pathname = '/products/sample'
      view.rerender(
         <ContentProvider
            document={{ revision: 'nav', content: defaultContent }}
         >
            <MobileBottomNav />
         </ContentProvider>
      )
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
   })
   it('expands the category list and closes after navigation in the mobile drawer', () => {
      navState.isOpen = true
      const categories = Array.from({ length: 10 }, (_, i) => ({
         id: `cat-${i}`,
         title: `دسته ${i}`,
         productCount: i,
         children:
            i === 0
               ? [{ id: 'child', title: 'زیر دسته', productCount: 1 }]
               : [],
      }))
      render(
         <ContentProvider
            document={{ revision: 'nav', content: defaultContent }}
         >
            <MobileCategoryDrawer categories={categories} />
         </ContentProvider>
      )
      expect(
         screen.queryByRole('link', { name: /دسته 9/ })
      ).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'more' }))
      expect(screen.getByRole('link', { name: /دسته 9/ })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('link', { name: /همه محصولات/ }))
      expect(navState.close).toHaveBeenCalled()
   })
   it('hides the categories section entirely when no category has products', () => {
      navState.isOpen = true
      render(
         <ContentProvider
            document={{ revision: 'nav', content: defaultContent }}
         >
            <MobileCategoryDrawer categories={[]} />
         </ContentProvider>
      )
      expect(screen.queryByText('categoriesLabel')).not.toBeInTheDocument()
      expect(screen.getByText('pagesLabel')).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: /همه محصولات/ })
      ).toBeInTheDocument()
   })
})
