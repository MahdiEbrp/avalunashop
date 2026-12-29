import ProductsPage from '@/app/admin/(dashboard)/products/page'
import { render, screen, within } from '@testing-library/react'

import { signInAsAdmin } from '../support/admin-actor'
import { prismaMock } from '../support/db'
import { stubLocation } from '../support/location'
import { chooseRadixOption, radixUser } from '../support/radix-select'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})

const product = {
   id: 'p1',
   title: 'Runner',
   price: 100,
   discount: 10,
   stock: 3,
   isAvailable: true,
   brandId: 'br1',
   images: ['https://cdn.example.com/a.png'],
   categories: [{ title: 'Shoes' }],
   brand: { title: 'Acme' },
   _count: { orders: 2 },
}

const renderPage = (searchParams: Record<string, string> = {}) =>
   ProductsPage({ searchParams: Promise.resolve(searchParams) })

const filteredWhere = () => {
   /* The filtered count is issued first — it decides the clamped page —
      before the bare total and the fixed tallies. */
   const calls = prismaMock.product.count.mock.calls
   const where = calls[0]?.[0]?.where as Record<string, unknown> | undefined

   return where ?? {}
}

beforeEach(() => {
   signInAsAdmin()
   prismaMock.product.count.mockResolvedValue(100)
   prismaMock.product.findMany.mockResolvedValue([product])
   prismaMock.category.findMany.mockResolvedValue([])
   prismaMock.brand.findMany.mockResolvedValue([])
})

describe('admin products page query building', () => {
   it('filters by the full search parameter set', async () => {
      render(
         await renderPage({
            q: 'Runner',
            category: 'c1',
            brand: 'br1',
            availability: 'available',
            discount: '1',
            stock: 'low',
            page: '2',
         })
      )

      expect(filteredWhere()).toMatchObject({
         /* Persian-aware search: the query is normalized (lowercased
            variant) and variant SKUs are searched too. */
         OR: [
            { title: { contains: 'runner', mode: 'insensitive' } },
            { id: { equals: 'Runner' } },
            {
               variants: {
                  some: {
                     OR: [{ sku: { contains: 'runner', mode: 'insensitive' } }],
                  },
               },
            },
         ],
         categories: { some: { id: { in: ['c1'] } } },
         brandId: 'br1',
         isAvailable: true,
         discount: { gt: 0 },
         stock: { gte: 1, lte: 5 },
      })
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ skip: 25, take: 25 })
      )
   })

   it('ignores whitespace-only queries and applies the unavailable/out-of-stock filters', async () => {
      render(
         await renderPage({
            q: ' '.repeat(3),
            availability: 'unavailable',
            stock: 'out',
         })
      )

      const where = filteredWhere()

      expect(where).toMatchObject({ isAvailable: false, stock: { equals: 0 } })
      expect(where).not.toHaveProperty('OR')
   })

   it('falls back to page 1 for an invalid page parameter', async () => {
      render(await renderPage({ page: 'nope' }))

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ skip: 0 })
      )
   })

   it('renders the previous and next page links on a middle page', async () => {
      render(await renderPage({ page: '2', q: 'Runner' }))

      const previous = screen.getByRole('link', { name: 'قبلی' })
      const next = screen.getByRole('link', { name: 'بعدی' })

      expect(previous).toHaveAttribute(
         'href',
         expect.stringContaining('page=1')
      )
      expect(next).toHaveAttribute('href', expect.stringContaining('page=3'))
      expect(previous).toHaveAttribute(
         'href',
         expect.stringContaining('q=Runner')
      )

      /* The current page is a span, not a link to itself. Scoped to the nav:
         a "۲" also appears in the stock column, and an unscoped lookup would
         match whichever came first in the document. */
      const pager = screen.getByRole('navigation', { name: 'صفحه‌بندی' })
      expect(within(pager).getByText('۲')).toHaveAttribute(
         'aria-current',
         'page'
      )
   })

   it('disables the next control on the last page', async () => {
      /* 30 rows at 25 a page: page 2 is the last of two. (A single page
         renders no pager at all.) */
      prismaMock.product.count.mockResolvedValue(30)

      render(await renderPage({ page: '2' }))

      expect(
         screen.queryByRole('link', { name: 'بعدی' })
      ).not.toBeInTheDocument()
      expect(screen.getByLabelText('بعدی')).toHaveAttribute(
         'aria-disabled',
         'true'
      )
   })

   it('drops empty-string params from the pagination links', async () => {
      render(await renderPage({ page: '2', q: '' }))

      const previous = screen.getByRole('link', { name: 'قبلی' })

      expect(previous).toHaveAttribute('href', '/admin/products?page=1')
   })

   it('disables the previous control on the first page', async () => {
      render(await renderPage({}))

      expect(screen.getByLabelText('قبلی')).toHaveAttribute(
         'aria-disabled',
         'true'
      )
   })

   it('renders an empty fallback for missing brand and category titles', async () => {
      prismaMock.product.findMany.mockResolvedValue([
         {
            ...product,
            categories: [],
            brand: null,
            images: [],
         },
      ])

      render(await renderPage({}))

      expect(screen.getAllByText('—').length).toBeGreaterThan(0)
   })
})

function activeTabIn() {
   return screen
      .getAllByRole('tab')
      .find((tab) => tab.getAttribute('aria-selected') === 'true')
}

describe('products page segment tabs', () => {
   /* The tab is derived from the same params the query reads, so there is no
      second source of truth to fall out of sync with the table. */
   const activeTab = activeTabIn

   it('lands on همه with no params', async () => {
      render(await renderPage({}))

      expect(activeTab()).toHaveTextContent('همه')
   })

   it.each([
      [{ stock: 'out' }, 'ناموجود'],
      [{ stock: 'low' }, 'کم‌موجودی'],
      [{ discount: '1' }, 'تخفیف‌دار'],
      [{ availability: 'available' }, 'فعال'],
   ])('selects the tab for %o', async (params, label) => {
      render(await renderPage(params))

      expect(activeTab()).toHaveTextContent(label)
   })

   it('lets stock win when several filters are present', async () => {
      render(await renderPage({ stock: 'out', discount: '1' }))

      /* Precedence matches the order the tabs are read; the URL is the
         authority either way. */
      expect(activeTab()).toHaveTextContent('ناموجود')
   })

   it('treats a whitespace query as no filter at all', async () => {
      render(await renderPage({ q: ' '.repeat(3) }))

      expect(activeTab()).toHaveTextContent('همه')
   })

   it('asks the table for the fresh-store empty state until a filter is set', async () => {
      prismaMock.product.findMany.mockResolvedValue([])

      const { unmount } = render(await renderPage({}))
      expect(screen.getByText('هنوز محصولی ثبت نشده')).toBeInTheDocument()

      unmount()

      render(await renderPage({ brand: 'br1' }))
      expect(screen.getByText('محصولی پیدا نشد')).toBeInTheDocument()
   })

   it('counts the fixed tallies for the tab labels', async () => {
      await renderPage({})

      const whereArgs = prismaMock.product.count.mock.calls.map(
         (call) => call[0]?.where
      )

      /* «فعال»/stock/discount tallies are scoped to published products: a
         draft with isAvailable=true is not selling. */
      expect(whereArgs).toContainEqual({
         status: 'PUBLISHED',
         isAvailable: true,
      })
      /* `gte: 1` — «کم‌موجود» must not include sold-out products, or the tab
         count and the tab's own rows disagree. */
      expect(whereArgs).toContainEqual({
         status: 'PUBLISHED',
         stock: { gte: 1, lte: 5 },
      })
      expect(whereArgs).toContainEqual({ status: 'PUBLISHED', stock: 0 })
      expect(whereArgs).toContainEqual({
         status: 'PUBLISHED',
         discount: { gt: 0 },
      })
      expect(whereArgs).toContainEqual({ status: 'DRAFT' })
      expect(whereArgs).toContainEqual({ status: 'ARCHIVED' })
   })
})

describe('products page pagination wiring', () => {
   it('keeps the page size in the page links and resets to page 1 on resize', async () => {
      /* 100 products at 25 a page is four pages, so page 2 has a next. */
      render(await renderPage({ per: '25', page: '2', brand: 'br1' }))

      /* The rendered links carry `per`, so paging does not silently resize. */
      const next = screen.getByRole('link', { name: 'بعدی' })
      expect(next).toHaveAttribute('href', expect.stringContaining('per=25'))
      expect(next).toHaveAttribute('href', expect.stringContaining('page=3'))

      /* The bar renders a picker and a count-labelled export. */
      /* Radix select: the trigger shows the size, it has no DOM value. */
      expect(
         screen.getByRole('combobox', { name: 'تعداد در صفحه' })
      ).toHaveTextContent('۲۵')
      /* Both the header and the bar offer the export; the bar's is the one
         that sits beside the range sentence. */
      expect(
         screen.getAllByRole('button', { name: /خروجی \(۱۰۰ مورد\)/ }).length
      ).toBeGreaterThan(0)
   })

   it('honours a valid page size when querying', async () => {
      await renderPage({ per: '100' })

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 100 })
      )
   })

   it('ignores a page size outside the offered set', async () => {
      await renderPage({ per: '7' })

      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 25 })
      )
   })
})

describe('products page size picker', () => {
   it('builds a page-1 URL that keeps the filters and changes the size', async () => {
      const assign = vi.fn()
      /* `stubLocation` copies origin/host, which `next/image` needs. */
      stubLocation({ assign })

      render(await renderPage({ per: '25', page: '3', brand: 'br1' }))

      const picker = screen.getByRole('combobox', {
         name: 'تعداد در صفحه',
      })
      await chooseRadixOption(radixUser(), picker, '۵۰')

      /* The size is in the URL so the server can see it; paging back to 1
         stops the user landing on an out-of-range page after a resize. */
      expect(assign).toHaveBeenCalledWith(expect.stringContaining('per=50'))
      expect(assign).toHaveBeenCalledWith(expect.stringContaining('page=1'))
      expect(assign).toHaveBeenCalledWith(expect.stringContaining('brand=br1'))
      vi.unstubAllGlobals()
   })
})
