import { ResponsiveFilters } from '@/app/(store)/(routes)/products/components/responsive-filters'
import { CategoryMegaMenu } from '@/components/layout/category-mega-menu'
import { MobileCategoryDrawer } from '@/components/layout/mobile-category-drawer'
import { MobileMenuProvider, useMobileMenu } from '@/state/MobileMenu'
import {
   act,
   fireEvent,
   render,
   screen,
   waitFor,
   within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('next/navigation', () => import('../support/navigation'))

const tree = [
   {
      id: 'electronics',
      title: 'الکترونیک',
      image: '/categories/electronics.webp',
      parentId: null,
      sortOrder: 0,
      productCount: 2,
      products: [],
      children: [
         {
            id: 'mobile',
            title: 'موبایل',
            parentId: 'electronics',
            sortOrder: 0,
            productCount: 2,
            children: [
               {
                  id: 'samsung',
                  title: 'سامسونگ',
                  image: '/categories/samsung.webp',
                  parentId: 'mobile',
                  sortOrder: 0,
                  productCount: 2,
                  children: [],
               },
            ],
         },
      ],
   },
]

it('renders only roots in the mega rail and keeps child levels in its preview', async () => {
   const user = userEvent.setup()
   render(<CategoryMegaMenu categories={tree} />)
   const trigger = screen.getByRole('button', { name: 'دسته‌بندی کالاها' })
   await user.click(trigger)
   const region = screen.getByRole('region')
   const rail = within(region).getByRole('list', { name: 'دسته‌بندی‌ها' })
   expect(within(rail).getAllByRole('link')).toHaveLength(1)
   expect(
      within(rail)
         .getByRole('link', { name: /الکترونیک/ })
         .querySelector('img')
         ?.getAttribute('src')
   ).toContain('electronics.webp')
   expect(
      within(rail).getByRole('link', { name: /الکترونیک/ })
   ).toHaveAttribute('href', '/products?category=electronics')
   expect(
      within(region).getByRole('link', { name: /سامسونگ/ })
   ).toHaveAttribute('href', '/products?category=samsung')
   await user.tab()
   await user.keyboard('{Escape}')
   expect(screen.queryByRole('region')).not.toBeInTheDocument()
   await waitFor(() => expect(trigger).toHaveFocus())
})

it('uses container columns, caps third-level links at seven, and hides deeper descendants and counts', async () => {
   const grandchildren = Array.from({ length: 10 }, (_, index) => ({
      id: `grandchild-${index}`,
      title: `نوه ${index}`,
      parentId: 'second-a',
      sortOrder: index,
      productCount: 999,
      children:
         index === 0
            ? [
                 {
                    id: 'level-four',
                    title: 'سطح چهار',
                    parentId: 'grandchild-0',
                    sortOrder: 0,
                    productCount: 123,
                    children: [],
                 },
              ]
            : [],
   }))
   const root = {
      id: 'root',
      title: 'والد',
      parentId: null,
      sortOrder: 0,
      productCount: 888,
      products: [],
      children: [
         {
            id: 'second-a',
            title: 'زیرشاخه نخست',
            parentId: 'root',
            sortOrder: 0,
            productCount: 777,
            iconName: 'bag' as const,
            children: grandchildren,
         },
         {
            id: 'second-b',
            title: 'زیرشاخه دوم',
            parentId: 'root',
            sortOrder: 1,
            productCount: 666,
            children: [],
         },
      ],
   }
   const user = userEvent.setup()
   render(<CategoryMegaMenu categories={[root]} />)
   await user.click(screen.getByRole('button', { name: 'دسته‌بندی کالاها' }))
   const region = screen.getByRole('region')
   expect(region).toHaveClass('inset-x-0', 'mx-auto', 'h-auto')
   expect(region).toHaveClass('category-mega-panel')
   expect(region).not.toHaveClass('w-184', 'h-104')
   const rail = within(region).getByRole('list', { name: 'دسته‌بندی‌ها' })
   expect(rail).toHaveTextContent('۸۸۸')
   expect(rail).toHaveClass('w-60', 'xl:w-72')
   const preview = region.querySelector('[class~="@container"]')
   expect(preview).toBeInTheDocument()
   expect(preview).not.toHaveTextContent('۷۷۷')
   expect(preview).not.toHaveTextContent('۹۹۹')
   const columns = preview?.querySelector('ul[class*="@md:grid-cols-2"]')
   expect(columns).toHaveClass(
      '@md:grid-cols-2',
      '@2xl:grid-cols-3',
      '@4xl:grid-cols-4'
   )
   expect(columns?.children).toHaveLength(2)
   const column = columns?.firstElementChild as HTMLElement
   expect(
      within(column).getByRole('link', { name: /زیرشاخه نخست/ })
   ).toHaveAttribute('href', '/products?category=second-a')
   expect(within(column).getAllByRole('link', { name: /^نوه/ })).toHaveLength(7)
   expect(
      within(column).getByRole('link', { name: 'مشاهده همه' })
   ).toHaveAttribute('href', '/products?category=second-a')
   expect(
      within(region).queryByRole('link', { name: /نوه 7/ })
   ).not.toBeInTheDocument()
   expect(
      within(region).queryByRole('link', { name: 'سطح چهار' })
   ).not.toBeInTheDocument()
})

it('lays out leaf previews by available pane width, not viewport breakpoints', () => {
   render(
      <CategoryMegaMenu
         categories={[
            {
               id: 'leaf',
               title: 'برگ',
               productCount: 3,
               products: [{ id: 'p1', title: 'کالا' }],
            },
         ]}
      />
   )
   fireEvent.click(screen.getByRole('button', { name: 'دسته‌بندی کالاها' }))
   const region = screen.getByRole('region')
   const products = within(region).getByRole('link', { name: 'کالا' })
   expect(products.closest('ul')).toHaveClass('@md:grid-cols-2')
})

function MobileHarness() {
   const { toggle } = useMobileMenu()
   return (
      <>
         <button onClick={toggle}>بازکردن دسته‌ها</button>
         <MobileCategoryDrawer categories={tree} />
      </>
   )
}

it('expands nested mobile categories without flattening them and closes on a category selection', async () => {
   const user = userEvent.setup()
   render(
      <MobileMenuProvider>
         <MobileHarness />
      </MobileMenuProvider>
   )
   await user.click(screen.getByRole('button', { name: 'بازکردن دسته‌ها' }))
   expect(
      screen.getByText('زیردسته‌های الکترونیک').closest('details')
   ).not.toHaveAttribute('open')
   await user.click(screen.getByText('زیردسته‌های الکترونیک'))
   await user.click(screen.getByText('زیردسته‌های موبایل'))
   const leaf = screen.getByRole('link', { name: /سامسونگ/ })
   expect(leaf).toHaveAttribute('href', '/products?category=samsung')
   expect(leaf.querySelector('img')?.getAttribute('src')).toContain(
      'samsung.webp'
   )
   await user.click(leaf)
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('mounts one filter panel in a mobile dialog, closes on Escape and restores trigger focus', async () => {
   const originalMatchMedia = globalThis.matchMedia
   vi.spyOn(globalThis, 'matchMedia').mockImplementation((query) =>
      Object.assign(
         Object.defineProperties(originalMatchMedia(query), {
            matches: { configurable: true, value: query.includes('max-width') },
            media: { configurable: true, value: query },
         }),
         {
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: () => false,
         }
      )
   )
   const user = userEvent.setup()
   render(
      <ResponsiveFilters title="فیلترها">
         <label>
            جستجوی برند
            <input />
         </label>
      </ResponsiveFilters>
   )
   const trigger = screen.getByRole('button', { name: 'فیلترها' })
   expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
   await user.click(trigger)
   expect(screen.getAllByRole('textbox')).toHaveLength(1)
   expect(screen.getAllByTestId('listing-filters')).toHaveLength(1)
   expect(screen.getByRole('dialog', { name: 'فیلترها' })).toBeInTheDocument()
   fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
   await waitFor(() => expect(trigger).toHaveFocus())
})

it('opens the mega menu with ArrowDown, ignores other keys, and keeps Escape closed after hover timers', async () => {
   const user = userEvent.setup()
   render(<CategoryMegaMenu categories={tree} />)
   const trigger = screen.getByRole('button', { name: 'دسته‌بندی کالاها' })
   trigger.focus()
   await user.keyboard('x')
   expect(screen.queryByRole('region')).not.toBeInTheDocument()
   await user.keyboard('{ArrowDown}')
   expect(screen.getByRole('region')).toBeInTheDocument()
   await user.keyboard('{Escape}')
   expect(trigger).toHaveFocus()
   expect(screen.queryByRole('region')).not.toBeInTheDocument()
})

it('keeps a server-rendered inline filter fallback before hydration', async () => {
   const { renderToString } = await import('react-dom/server')
   const html = renderToString(
      <ResponsiveFilters title="فیلترها">
         <p>فیلتر سرور</p>
      </ResponsiveFilters>
   )
   expect(html).toContain('فیلتر سرور')
   expect(html).toContain('listing-filters')
})

it('cancels a pending hover-close on Escape and handles a category without preview products', () => {
   vi.useFakeTimers()
   try {
      const { container } = render(
         <CategoryMegaMenu
            categories={[
               { id: 'empty-preview', title: 'دسته', productCount: 1 },
            ]}
         />
      )
      const root = container.firstElementChild
      if (!root) throw new Error('Missing menu root')
      fireEvent.mouseEnter(root)
      act(() => {
         vi.advanceTimersByTime(200)
      })
      expect(
         screen.getByText('محصولی در این دسته ثبت نشده است.')
      ).toBeInTheDocument()
      fireEvent.mouseLeave(root)
      fireEvent.keyDown(document, { key: 'Escape' })
      act(() => {
         vi.advanceTimersByTime(200)
      })
      expect(screen.queryByRole('region')).not.toBeInTheDocument()
   } finally {
      vi.useRealTimers()
   }
})

it('makes the tenth root reachable through explicit more controls on desktop and mobile', async () => {
   const roots = Array.from({ length: 11 }, (_, index) => ({
      ...tree[0],
      id: `root-${index}`,
      title: `گروه ${index}`,
      children: [],
   }))
   const user = userEvent.setup()
   const desktop = render(<CategoryMegaMenu categories={roots} />)
   await user.click(screen.getByRole('button', { name: 'دسته‌بندی کالاها' }))
   expect(
      screen.queryByRole('link', { name: /گروه 10/ })
   ).not.toBeInTheDocument()
   await user.click(screen.getByRole('button', { name: 'بیشتر…' }))
   expect(screen.getByRole('link', { name: /گروه 10/ })).toHaveAttribute(
      'href',
      '/products?category=root-10'
   )
   await user.click(screen.getByRole('button', { name: 'نمایش کمتر' }))
   expect(
      screen.queryByRole('link', { name: /گروه 10/ })
   ).not.toBeInTheDocument()
   desktop.unmount()
   function ManyRoots() {
      const { toggle } = useMobileMenu()
      return (
         <>
            <button onClick={toggle}>بازکردن</button>
            <MobileCategoryDrawer categories={roots} />
         </>
      )
   }
   render(
      <MobileMenuProvider>
         <ManyRoots />
      </MobileMenuProvider>
   )
   await user.click(screen.getByRole('button', { name: 'بازکردن' }))
   expect(
      screen.queryByRole('link', { name: /گروه 10/ })
   ).not.toBeInTheDocument()
   await user.click(screen.getByRole('button', { name: 'بیشتر…' }))
   expect(screen.getByRole('link', { name: /گروه 10/ })).toHaveAttribute(
      'href',
      '/products?category=root-10'
   )
})
