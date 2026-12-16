import { ResponsiveFilters } from '@/app/(store)/(routes)/products/components/responsive-filters'
import { CategoryMegaMenu } from '@/components/layout/category-mega-menu'
import { MobileCategoryDrawer } from '@/components/layout/mobile-category-drawer'
import { MobileMenuProvider, useMobileMenu } from '@/state/MobileMenu'
import {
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
   await user.click(leaf)
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('mounts one filter panel in a mobile dialog, closes on Escape and restores trigger focus', async () => {
   const originalMatchMedia = globalThis.matchMedia
   vi.spyOn(globalThis, 'matchMedia').mockImplementation((query) =>
      Object.assign(originalMatchMedia(query), {
         matches: query.includes('max-width'),
         media: query,
         onchange: null,
         addEventListener: vi.fn(),
         removeEventListener: vi.fn(),
         dispatchEvent: () => false,
      })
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
