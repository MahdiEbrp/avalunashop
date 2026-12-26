import ProductsLoading from '@/app/(store)/(routes)/products/loading'
import ProductsPage from '@/app/(store)/(routes)/products/page'
import { render, screen } from '@testing-library/react'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/navigation', () => import('../support/navigation'))

const hrefParams = (link: HTMLElement) =>
   new URL(link.getAttribute('href') ?? '', 'https://shop.test').searchParams

describe('products toolbar active-filter chips', () => {
   beforeEach(() => {
      prismaMock.brand.findMany.mockResolvedValue([
         { id: 'br1', title: 'Acme' },
         { id: 'br2', title: 'Globex' },
      ])
   })

   it('removes exactly one brand from its chip and keeps the rest', async () => {
      prismaMock.product.count.mockResolvedValue(3)
      prismaMock.product.findMany.mockResolvedValue([])
      render(
         await ProductsPage({
            searchParams: Promise.resolve({
               brand: 'br1,br2',
               q: 'کیف',
               sort: 'least_expensive',
               isAvailable: 'true',
               page: '2',
            }),
         })
      )

      const chip = screen.getByRole('link', { name: 'حذف فیلتر: Acme' })
      const params = hrefParams(chip)
      expect(params.get('brand')).toBe('br2')
      expect(params.get('q')).toBe('کیف')
      expect(params.get('sort')).toBe('least_expensive')
      expect(params.get('isAvailable')).toBe('true')
      /* Removing a filter resets pagination instead of stranding page 2. */
      expect(params.has('page')).toBe(false)

      const availability = screen.getByRole('link', {
         name: 'حذف فیلتر: فقط کالاهای موجود',
      })
      expect(hrefParams(availability).has('isAvailable')).toBe(false)
      expect(hrefParams(availability).get('brand')).toBe('br1,br2')
   })

   it('clears every filter at once but keeps the sort', async () => {
      prismaMock.product.count.mockResolvedValue(0)
      prismaMock.product.findMany.mockResolvedValue([])
      render(
         await ProductsPage({
            searchParams: Promise.resolve({
               brand: 'br1',
               q: 'کیف',
               sort: 'most_expensive',
            }),
         })
      )

      const clearAll = screen.getByRole('link', {
         name: 'حذف همهٔ فیلترها',
      })
      const params = hrefParams(clearAll)
      expect(params.get('sort')).toBe('most_expensive')
      expect(params.has('brand')).toBe(false)
      expect(params.has('q')).toBe(false)

      /* The empty state offers the way back to the full catalogue. */
      expect(screen.getByText('محصولی پیدا نشد')).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'مشاهدهٔ همهٔ محصولات' })
      ).toHaveAttribute('href', '/products')
   })

   it('shows no chip row when nothing is filtered', async () => {
      prismaMock.product.count.mockResolvedValue(1)
      prismaMock.product.findMany.mockResolvedValue([])
      render(await ProductsPage({ searchParams: Promise.resolve({}) }))

      expect(
         screen.queryByRole('link', { name: 'حذف همهٔ فیلترها' })
      ).not.toBeInTheDocument()
   })
})

describe('products numbered pagination', () => {
   it('windows the page numbers around the current page', async () => {
      prismaMock.product.count.mockResolvedValue(240)
      prismaMock.product.findMany.mockResolvedValue([])
      render(
         await ProductsPage({
            searchParams: Promise.resolve({ page: '10', q: 'کیف' }),
         })
      )

      expect(screen.getByText('۱۰')).toHaveAttribute('aria-current', 'page')
      for (const label of ['صفحهٔ ۱', 'صفحهٔ ۹', 'صفحهٔ ۱۱', 'صفحهٔ ۲۰']) {
         expect(screen.getByRole('link', { name: label })).toBeInTheDocument()
      }
      expect(
         screen.queryByRole('link', { name: 'صفحهٔ ۵' })
      ).not.toBeInTheDocument()
      /* Numbered links preserve the active search like prev/next do. */
      expect(
         hrefParams(screen.getByRole('link', { name: 'صفحهٔ ۱۱' })).get('q')
      ).toBe('کیف')
      expect(screen.getByText(/صفحه ۱۰ از ۲۰/)).toBeInTheDocument()
   })
})

describe('products loading state', () => {
   it('announces itself and mirrors the listing layout', async () => {
      render(await ProductsLoading())
      expect(
         screen.getByRole('status', { name: 'در حال بارگذاری محصولات…' })
      ).toBeInTheDocument()
   })
})
