import { UserCombobox } from '@/app/(store)/(routes)/profile/components/switcher'
import { BrandStrip } from '@/components/home/brand-strip'
import { BackToTopButton } from '@/components/layout/back-to-top-button'
import Footer from '@/components/layout/footer'
import { ProductCard } from '@/components/product/product-card'
import { ProductSectionTabs } from '@/components/product/product-section-tabs'
import type { ProductSummary } from '@/types/product'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('next/navigation', () => import('../support/navigation'))
vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => ({ authenticated: false }),
}))

const product: ProductSummary = {
   id: 'p1',
   title: 'کفش',
   description: '',
   price: 100,
   discount: 20,
   stock: 3,
   isAvailable: true,
   isFastDelivery: false,
   images: ['/shoe.png'],
   categories: [],
   brand: null,
}

it('keeps the wishlist button outside every product link', () => {
   const { container } = render(<ProductCard product={product} />)
   const heart = screen.getByRole('button', { name: /علاقه/ })
   expect(heart.closest('a')).toBeNull()
   expect(container.querySelector('a button')).toBeNull()
   expect(screen.getByText('تومان')).toBeInTheDocument()
   expect(screen.getByText(/فقط ۳ عدد/)).toBeInTheDocument()
})

it('shows policy links instead of unverified delivery/returns guarantees', () => {
   render(<Footer />)
   const footer = screen.getByRole('contentinfo')
   for (const path of ['/terms', '/returns', '/shipping', '/faq']) {
      expect(
         [...footer.querySelectorAll('a')].some(
            (link) => link.getAttribute('href') === path
         )
      ).toBe(true)
   }
   expect(
      within(footer).queryByText('۷ روز مهلت تست و مرجوعی')
   ).not.toBeInTheDocument()
   expect(
      within(footer).queryByText('ارسال سریع به سراسر کشور')
   ).not.toBeInTheDocument()
})

it('announces the brand once rather than repeating logo alt text and title', () => {
   render(
      <BrandStrip
         brands={[
            {
               id: 'b',
               title: 'Acme',
               logo: '/logo.png',
               href: '/products?brand=Acme',
            },
         ]}
         title="Brands"
         ariaLabel="Brands"
      />
   )
   expect(screen.getByRole('link', { name: 'Acme' })).toHaveAttribute(
      'href',
      '/products?brand=Acme'
   )
})

it('does not nest profile buttons or links and exposes real navigation menu items', async () => {
   const { container } = render(<UserCombobox initialValue="/profile/orders" />)
   expect(container.querySelector('button button')).toBeNull()
   expect(screen.getAllByRole('button')).toHaveLength(1)
   await userEvent.setup().click(screen.getByRole('button'))
   const item = screen.getByRole('menuitem', { name: 'سفارش‌ها' })
   expect(item.tagName).toBe('A')
   expect(item).toHaveAttribute('href', '/profile/orders')
})

it('supports RTL tab arrows, Home/End and reduced-motion section scrolling', () => {
   const scroll = vi.fn()
   Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scroll,
   })
   vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
   )
   const { unmount } = render(
      <>
         <ProductSectionTabs
            tabs={[
               { id: 'first', label: 'اول' },
               { id: 'second', label: 'دوم' },
            ]}
         />
         <section id="first" />
         <section id="second" />
      </>
   )
   const first = screen.getByRole('tab', { name: 'اول' })
   const second = screen.getByRole('tab', { name: 'دوم' })
   expect(first).toHaveAttribute('tabindex', '0')
   expect(second).toHaveAttribute('tabindex', '-1')
   fireEvent.keyDown(first, { key: 'ArrowLeft' })
   expect(second).toHaveFocus()
   expect(second).toHaveAttribute('aria-selected', 'true')
   expect(scroll).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
   fireEvent.keyDown(second, { key: 'ArrowLeft' })
   expect(first).toHaveFocus()
   fireEvent.keyDown(first, { key: 'End' })
   expect(second).toHaveFocus()
   fireEvent.keyDown(second, { key: 'Home' })
   expect(first).toHaveFocus()
   fireEvent.keyDown(first, { key: 'ArrowRight' })
   expect(second).toHaveFocus()
   const count = scroll.mock.calls.length
   fireEvent.keyDown(second, { key: 'Escape' })
   expect(scroll).toHaveBeenCalledTimes(count)
   unmount()
   vi.unstubAllGlobals()
})

it('respects reduced motion when returning to the top', () => {
   vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
   )
   vi.stubGlobal('scrollY', 500)
   const scroll = vi.fn()
   vi.stubGlobal('scrollTo', scroll)
   const { unmount } = render(<BackToTopButton />)
   fireEvent.click(screen.getByRole('button', { name: /بازگشت/ }))
   expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
   unmount()
   vi.unstubAllGlobals()
})
