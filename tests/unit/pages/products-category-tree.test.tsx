import ProductsPage, {
   generateMetadata,
} from '@/app/(store)/(routes)/products/page'
import { render, screen, within } from '@testing-library/react'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/navigation', () => import('../support/navigation'))

const categories = [
   {
      id: 'electronics',
      title: 'الکترونیک',
      description: 'توضیحات دستهٔ والد',
      image: '/categories/electronics.webp',
      parentId: null,
      sortOrder: 0,
      productCount: 2,
   },
   {
      id: 'mobile',
      title: 'موبایل',
      parentId: 'electronics',
      sortOrder: 0,
      productCount: 2,
   },
   {
      id: 'samsung',
      title: 'سامسونگ',
      parentId: 'mobile',
      sortOrder: 0,
      productCount: 2,
   },
]

beforeEach(() => {
   prismaMock.$queryRaw.mockResolvedValue(categories)
   prismaMock.brand.findMany.mockResolvedValue([
      { id: 'brand-1', title: 'برند تست' },
   ])
   prismaMock.product.count.mockResolvedValue(30)
   prismaMock.product.findMany.mockResolvedValue([])
})

it.each(['electronics', 'الکترونیک'])(
   'includes descendants for stable and legacy parent selection: %s',
   async (category) => {
      render(
         await ProductsPage({
            searchParams: Promise.resolve({
               category,
               brand: 'brand-1',
               q: 'گوشی',
               sort: 'least_expensive',
               page: '2',
            }),
         })
      )
      expect(prismaMock.product.count).toHaveBeenCalledWith({
         where: expect.objectContaining({
            status: 'PUBLISHED',
            categories: {
               some: { id: { in: ['electronics', 'mobile', 'samsung'] } },
            },
            brand: { is: { id: 'brand-1' } },
         }),
      })
      const panel = screen.getByTestId('listing-filters')
      expect(
         within(panel)
            .getByRole('link', { name: /الکترونیک/ })
            .querySelector('img')
            ?.getAttribute('src')
      ).toContain('electronics.webp')
      expect(
         within(panel).getByRole('link', { name: /الکترونیک/ })
      ).toHaveAttribute('aria-current', 'page')
      expect(
         within(panel).getByRole('checkbox', { name: /برند تست/ })
      ).toBeChecked()
      const child = within(panel).getByRole('link', {
         name: /موبایل/,
         hidden: true,
      })
      const url = new URL(child.getAttribute('href') ?? '', 'https://shop.test')
      expect(url.searchParams.get('category')).toBe('mobile')
      expect(url.searchParams.get('brand')).toBe('brand-1')
      expect(url.searchParams.get('q')).toBe('گوشی')
      expect(url.searchParams.has('page')).toBe(false)
      const next = new URL(
         screen.getByRole('link', { name: 'بعدی' }).getAttribute('href') ?? '',
         'https://shop.test'
      )
      expect(next.searchParams.get('category')).toBe(category)
      expect(next.searchParams.get('brand')).toBe('brand-1')
      expect(document.querySelector('input[name="category"]')).toHaveValue(
         category
      )
      expect(screen.getAllByTestId('listing-filters')).toHaveLength(1)
   }
)

it('heads a child listing with the exact child, not its parent', async () => {
   render(
      await ProductsPage({
         searchParams: Promise.resolve({ category: 'mobile' }),
      })
   )
   expect(
      screen.getByRole('heading', { level: 2, name: 'موبایل' })
   ).toBeInTheDocument()
   expect(
      screen.getByText('محصولات دسته‌بندی «موبایل» در آوالونا شاپ')
   ).toBeInTheDocument()
   expect(screen.queryByText('توضیحات دستهٔ والد')).not.toBeInTheDocument()
   const breadcrumb = screen.getByRole('navigation', { name: /مسیر/ })
   expect(
      within(breadcrumb).getByRole('link', { name: 'الکترونیک' })
   ).toHaveAttribute('href', '/products?category=electronics')
   expect(within(breadcrumb).getByText('موبایل')).toHaveAttribute(
      'aria-current',
      'page'
   )
   // Listing still expands to descendants; only the display name is exact.
   expect(prismaMock.product.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
         categories: { some: { id: { in: ['mobile', 'samsung'] } } },
      }),
   })
   await expect(
      generateMetadata({
         searchParams: Promise.resolve({ category: 'mobile' }),
      })
   ).resolves.toEqual({
      title: 'موبایل',
      description: 'محصولات دسته‌بندی «موبایل» در آوالونا شاپ',
   })
})

it('does not turn an unknown category into an unfiltered catalogue', async () => {
   await ProductsPage({
      searchParams: Promise.resolve({ category: 'deleted' }),
   })
   expect(prismaMock.product.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
         categories: { some: { id: { in: [] } } },
      }),
   })
})

it('resets category-specific facets while keeping other discovery filters', async () => {
   render(
      await ProductsPage({
         searchParams: Promise.resolve({
            category: 'samsung',
            brand: 'brand-1',
            q: 'گوشی',
            'attr.color': 'red',
            min_weight: '5',
            facets: 'color',
            page: '2',
         }),
      })
   )
   const panel = screen.getByTestId('listing-filters')
   const link = within(panel).getByRole('link', {
      name: /موبایل/,
      hidden: true,
   })
   const params = new URL(link.getAttribute('href') ?? '', 'https://shop.test')
      .searchParams
   expect(Object.fromEntries(params)).toEqual({
      q: 'گوشی',
      category: 'mobile',
      brand: 'brand-1',
   })
})

it.each(['brand-1', 'برند تست'])(
   'resolves stable and legacy brand selections to the same database id: %s',
   async (brand) => {
      await ProductsPage({ searchParams: Promise.resolve({ brand }) })
      expect(prismaMock.product.count).toHaveBeenCalledWith({
         where: expect.objectContaining({ brand: { is: { id: 'brand-1' } } }),
      })
   }
)

it('prefers a brand id over another brand with that title', async () => {
   prismaMock.brand.findMany.mockResolvedValue([
      { id: 'other', title: 'brand-1' },
      { id: 'brand-1', title: 'برند تست' },
   ])
   await ProductsPage({ searchParams: Promise.resolve({ brand: 'brand-1' }) })
   expect(prismaMock.product.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ brand: { is: { id: 'brand-1' } } }),
   })
})

it('applies multi-brand OR selection together with category descendants', async () => {
   prismaMock.brand.findMany.mockResolvedValue([{ id: 'a', title: 'الف' }, { id: 'b', title: 'ب' }])
   await ProductsPage({ searchParams: Promise.resolve({ category: 'electronics', brand: 'a,b' }) })
   expect(prismaMock.product.count).toHaveBeenCalledWith({ where: expect.objectContaining({ categories: { some: { id: { in: ['electronics', 'mobile', 'samsung'] } } }, brand: { is: { id: { in: ['a', 'b'] } } } }) })
   expect(prismaMock.product.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: expect.not.objectContaining({ brand: expect.anything() }) }))
})

it('shows zero rather than an undefined count if a discovery cache entry lacks a category', async () => {
   const discovery = await import('@/lib/catalog-discovery-counts')
   vi.spyOn(discovery, 'getDiscoveryCategoryCounts').mockResolvedValueOnce({})
   render(await ProductsPage({ searchParams: Promise.resolve({}) }))
   const panel = screen.getByTestId('listing-filters')
   expect(within(panel).getByRole('link', { name: /الکترونیک/ })).toHaveTextContent('۰')
})
