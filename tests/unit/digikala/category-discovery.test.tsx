import { CategoryGrid } from '@/components/home/category-grid'
import { render, screen } from '@testing-library/react'

it('uses real category artwork with a monogram fallback and Persian counts', () => {
   const { container } = render(
      <CategoryGrid
         categories={[
            {
               id: 'one',
               title: 'کیف',
               image: '/bag.png',
               href: '/products?category=bag',
               productCount: 12,
            },
            {
               id: 'two',
               title: 'زیورآلات',
               image: null,
               href: '/products?category=jewelry',
               productCount: 3,
            },
         ]}
         title="خرید بر اساس دسته‌بندی"
         countLabel="{count} محصول"
      />
   )
   const link = screen.getByRole('link', { name: 'کیف، ۱۲ محصول' })
   expect(link).toHaveAttribute('href', '/products?category=bag')
   const image = link.querySelector('img')
   expect(image).toHaveAttribute('alt', '')
   expect(image).toHaveAttribute('loading', 'lazy')
   expect(image).toHaveAttribute('sizes', '(min-width: 768px) 80px, 64px')
   expect(image?.getAttribute('src')).toContain('bag.png')
   expect(container.querySelectorAll('img')).toHaveLength(1)
   expect(screen.getByText('ز')).toHaveAttribute('aria-hidden', 'true')
   expect(
      screen.getByRole('link', { name: 'زیورآلات، ۳ محصول' })
   ).toHaveAttribute('href', '/products?category=jewelry')
})

it('omits the entire section for an empty catalogue', () => {
   const { container } = render(
      <CategoryGrid categories={[]} title="Categories" countLabel="{count}" />
   )
   expect(container).toBeEmptyDOMElement()
})
