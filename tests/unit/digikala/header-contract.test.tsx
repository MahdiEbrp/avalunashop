import Header from '@/components/layout/header'
import { ProductSectionTabs } from '@/components/product/product-section-tabs'
import { render, screen, within } from '@testing-library/react'

vi.mock('@/state/MobileMenu', () => ({
   useMobileMenu: () => ({ toggle: vi.fn() }),
}))
vi.mock('@/state/City', () => ({ useCity: () => ({ city: 'تهران' }) }))
vi.mock('@/components/layout/logo', () => ({
   Logo: () => <a href="/">Avaluna</a>,
}))
vi.mock('@/components/layout/search-bar', () => ({
   SearchBar: () => <input aria-label="جستجو" />,
}))
vi.mock('@/components/layout/auth-button', () => ({
   AuthButton: () => <button>ورود</button>,
}))
vi.mock('@/components/layout/cart-button', () => ({
   CartButton: () => <a href="/cart">سبد</a>,
}))
vi.mock('@/components/layout/category-mega-menu', () => ({
   CategoryMegaMenu: () => <button>دسته‌بندی‌ها</button>,
}))
vi.mock('@/components/layout/address-modal', () => ({
   AddressModal: () => null,
}))

it('keeps just the primary row sticky and places navigation and city outside it', () => {
   const { container } = render(<Header categories={[]} />)
   const sticky = screen.getByRole('banner')
   expect(sticky).toHaveClass('sticky', 'top-0')
   expect(
      within(sticky).getByRole('textbox', { name: 'جستجو' })
   ).toBeInTheDocument()
   const navigation = container.querySelector(
      '[data-slot="storefront-navigation"]'
   )
   if (!navigation) throw new Error('missing secondary navigation')
   expect(sticky.contains(navigation)).toBe(false)
   expect(navigation).not.toHaveClass('sticky')
   const location = screen.getByRole('button', { name: /ارسال به تهران/ })
   expect(navigation.contains(location)).toBe(true)
   expect(location).toHaveClass('whitespace-nowrap')
   expect(sticky.contains(location)).toBe(false)
})

it('aligns product tabs below the 64px sticky primary header', () => {
   render(<ProductSectionTabs tabs={[{ id: 'specs', label: 'مشخصات' }]} />)
   expect(
      screen.getByRole('navigation', { name: 'بخش‌های محصول' })
   ).toHaveClass('top-16')
})

it('keeps the location row available on mobile without making it sticky', () => {
   const { container } = render(<Header categories={[]} />)
   const navigation = container.querySelector('[data-slot="storefront-navigation"]')
   expect(navigation).not.toHaveClass('hidden', 'sticky')
   const location = screen.getByRole('button', { name: /ارسال به تهران/ })
   expect(location).toHaveClass('inline-flex', 'max-w-full')
   expect(location).not.toHaveClass('hidden')
   expect(location).toHaveAttribute('aria-expanded', 'false')
})
