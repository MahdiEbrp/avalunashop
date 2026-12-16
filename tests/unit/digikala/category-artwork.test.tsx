import { CategoryGrid } from '@/components/home/category-grid'
import { ShortcutIcons } from '@/components/home/shortcut-icons'
import { render, screen, within } from '@testing-library/react'

it('uses category artwork instead of a position-derived icon and keeps the category link accessible', () => {
   const { container } = render(
      <ShortcutIcons
         ariaLabel="میانبرها"
         items={[
            {
               id: 'c1',
               label: 'کفش',
               href: '/products?category=c1',
               image: '/categories/shoes.webp',
               icon: 'phone',
            },
         ]}
      />
   )
   const link = screen.getByRole('link', { name: 'کفش' })
   expect(link).toHaveAttribute('href', '/products?category=c1')
   const image = container.querySelector('img')
   expect(image).toHaveAttribute('alt', '')
   expect(image?.getAttribute('src')).toContain('shoes.webp')
   expect(link.querySelector('svg')).toBeNull()
})

it('shows an honest monogram without an image/icon, independent of category order', () => {
   const { container, rerender } = render(
      <ShortcutIcons
         ariaLabel="میانبرها"
         items={[{ id: 'c1', label: 'کفش', href: '/products?category=c1' }]}
      />
   )
   expect(within(screen.getByRole('link')).getByText('ک')).toBeInTheDocument()
   expect(container.querySelector('svg')).toBeNull()
   rerender(
      <ShortcutIcons
         ariaLabel="میانبرها"
         items={[
            { id: 'c2', label: 'زیورآلات', href: '/products?category=c2' },
            { id: 'c1', label: 'کفش', href: '/products?category=c1' },
         ]}
      />
   )
   expect(
      within(screen.getByRole('link', { name: 'کفش' })).getByText('ک')
   ).toBeInTheDocument()
})

it.each(['javascript:alert(1)', 'https://attacker.test/a.png'])(
   'uses the same monogram fallback for unsafe legacy artwork in both discovery components: %s',
   (image) => {
      render(
         <>
            <ShortcutIcons
               ariaLabel="میانبرها"
               items={[
                  {
                     id: 'c1',
                     label: 'کفش',
                     href: '/products?category=c1',
                     image,
                  },
               ]}
            />
            <CategoryGrid
               title="دسته‌ها"
               countLabel="{count} کالا"
               categories={[
                  {
                     id: 'c1',
                     title: 'کفش',
                     href: '/products?category=c1',
                     image,
                     productCount: 1,
                  },
               ]}
            />
         </>
      )
      for (const link of screen.getAllByRole('link')) {
         expect(link.querySelector('img')).toBeNull()
         expect(within(link).getByText('ک')).toBeInTheDocument()
      }
   }
)

it('retains an explicitly supplied curated icon and handles blank/unknown fallbacks', () => {
   const { container } = render(
      <ShortcutIcons
         ariaLabel="میانبرها"
         items={[
            { id: 'explicit', label: 'هدیه', href: '/gifts', icon: 'gift' },
            {
               id: 'unknown',
               label: 'کفش',
               href: '/shoes',
               icon: '__proto__' as never,
            },
            { id: 'blank', label: ' ', href: '/blank' },
         ]}
      />
   )
   expect(
      screen.getByRole('link', { name: 'هدیه' }).querySelector('svg')
   ).not.toBeNull()
   expect(screen.getByText('؟')).toBeInTheDocument()
   expect(container.querySelectorAll('svg')).toHaveLength(1)
})
