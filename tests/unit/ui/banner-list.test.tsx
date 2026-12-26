import { BannerFilters } from '@/app/admin/(dashboard)/banners/components/filters'
import { BannersTable } from '@/app/admin/(dashboard)/banners/components/table'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'react-hot-toast'

import { routerMock } from '../support/navigation'

let search = new URLSearchParams()
vi.mock('next/navigation', async () => {
   const nav = await import('../support/navigation')
   return { ...nav, useRouter: () => routerMock, useSearchParams: () => search }
})
vi.mock('react-hot-toast', () => ({
   toast: { success: vi.fn(), error: vi.fn() },
}))
const banner = (id: string, sortOrder: number, isActive = true) => ({
   id,
   label: `بنر ${id}`,
   sortOrder,
   isActive,
   image: '/test.png',
   mobileImage: null,
   linkUrl: null,
   createdAt: new Date('2026-01-01'),
   updatedAt: new Date('2026-01-01'),
   categories: [],
})
const b1 = banner('1', 1)
const b2 = banner('2', 2, false)
const items = [b1, b2] as never
const order = [
   { id: '1', sortOrder: 1 },
   { id: '2', sortOrder: 2 },
]
beforeEach(() => {
   search = new URLSearchParams()
   routerMock.push.mockClear()
   routerMock.refresh.mockClear()
   vi.mocked(toast.error).mockClear()
   vi.mocked(toast.success).mockClear()
})
afterEach(() => {
   vi.unstubAllGlobals()
})

describe('banner filters', () => {
   it('submits search and clears the page and empty query', () => {
      search = new URLSearchParams('page=2')
      render(<BannerFilters categories={[]} />)
      const trigger = screen.getByRole('button', { name: 'فیلتر بنرها' })
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(trigger)
      fireEvent.click(screen.getByRole('button', { name: 'اعمال فیلترها' }))
      expect(routerMock.push).toHaveBeenCalledWith('/admin/banners')
      fireEvent.change(screen.getByLabelText('جستجوی عنوان بنر'), {
         target: { value: ' فروش ' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'اعمال فیلترها' }))
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/banners?q=%D9%81%D8%B1%D9%88%D8%B4'
      )
   })
   it('opens for active filters, preserves them and supports clearing', async () => {
      search = new URLSearchParams('q=test&status=active&page=3')
      render(<BannerFilters categories={[{ id: 'c1', title: 'کفش' }]} />)
      expect(
         screen.getByRole('button', { name: 'فیلتر بنرها' })
      ).toHaveAttribute('aria-expanded', 'true')
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      await user.click(screen.getByRole('combobox', { name: 'دسته‌بندی' }))
      await user.click(await screen.findByRole('option', { name: 'کفش' }))
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/banners?q=test&status=active&category=c1'
      )
      await user.click(screen.getByRole('combobox', { name: 'وضعیت' }))
      await user.click(await screen.findByRole('option', { name: 'غیرفعال' }))
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/banners?q=test&status=inactive'
      )
      fireEvent.click(screen.getByRole('button', { name: 'پاک‌کردن فیلترها' }))
      expect(routerMock.push).toHaveBeenCalledWith('/admin/banners')
   })
   it('clears individual selects and normalizes an invalid status', async () => {
      search = new URLSearchParams('status=inactive&category=c1')
      render(<BannerFilters categories={[{ id: 'c1', title: 'کفش' }]} />)
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      await user.click(screen.getByRole('combobox', { name: 'وضعیت' }))
      await user.click(
         await screen.findByRole('option', { name: 'همه وضعیت‌ها' })
      )
      expect(routerMock.push).toHaveBeenCalledWith('/admin/banners?category=c1')
      await user.click(screen.getByRole('combobox', { name: 'دسته‌بندی' }))
      await user.click(
         await screen.findByRole('option', { name: 'همه دسته‌بندی‌ها' })
      )
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/banners?status=inactive'
      )
   })
   it('shows the default for an invalid status', () => {
      search = new URLSearchParams('status=invalid')
      render(<BannerFilters categories={[]} />)
      fireEvent.click(screen.getByRole('button', { name: 'فیلتر بنرها' }))
      expect(screen.getByRole('combobox', { name: 'وضعیت' })).toHaveTextContent(
         'همه وضعیت‌ها'
      )
   })
})

describe('banner table', () => {
   it('shows empty states and clear link', () => {
      const { rerender } = render(
         <BannersTable banners={[]} order={[]} hasActiveFilters={false} />
      )
      expect(
         screen.getByText('هنوز بنری ثبت نشده است. اولین بنر را بسازید.')
      ).toBeInTheDocument()
      rerender(<BannersTable banners={[]} order={[]} hasActiveFilters />)
      expect(
         screen.getByRole('link', { name: 'پاک‌کردن فیلترها' })
      ).toHaveAttribute('href', '/admin/banners')
   })
   it('shows actions and reorders global neighbors even across page boundaries', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('{}'))
      vi.stubGlobal('fetch', fetchMock)
      render(
         <BannersTable banners={[b2] as never} order={order} hasActiveFilters />
      )
      expect(
         screen.getAllByRole('link', { name: 'ویرایش' })[0]
      ).toHaveAttribute('href', '/admin/banners/2')
      expect(screen.getAllByText('غیرفعال').length).toBeGreaterThan(0)
      fireEvent.click(
         screen.getAllByRole('button', { name: 'انتقال به بالا' })[0]
      )
      await waitFor(() => {
         expect(routerMock.refresh).toHaveBeenCalled()
      })
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
         items: [
            { id: '2', sortOrder: 1 },
            { id: '1', sortOrder: 2 },
         ],
      })
   })
   it('normalizes equal order values before swapping', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('{}'))
      vi.stubGlobal('fetch', fetchMock)
      render(
         <BannersTable
            banners={items}
            order={[
               { id: '1', sortOrder: 0 },
               { id: '2', sortOrder: 0 },
            ]}
            hasActiveFilters={false}
         />
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'انتقال به پایین' })[0]
      )
      await waitFor(() => {
         expect(routerMock.refresh).toHaveBeenCalled()
      })
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
         items: [
            { id: '2', sortOrder: 0 },
            { id: '1', sortOrder: 1 },
         ],
      })
   })
   it('reports an error when ties would require reordering over 500 items', () => {
      const large = Array.from({ length: 501 }, (_, index) => ({
         id: String(index + 1),
         sortOrder: 0,
      }))
      render(
         <BannersTable banners={items} order={large} hasActiveFilters={false} />
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'انتقال به پایین' })[0]
      )
      expect(toast.error).toHaveBeenCalledWith(
         'ذخیرهٔ ترتیب انجام نشد. دوباره تلاش کنید.'
      )
   })
   it('renders categories and handles an absent order entry', () => {
      const linked = { ...b1, categories: [{ id: 'c1', title: 'کفش' }] }
      render(
         <BannersTable
            banners={[linked] as never}
            order={[]}
            hasActiveFilters={false}
         />
      )
      expect(screen.getAllByText(/کفش/).length).toBeGreaterThan(0)
      expect(
         screen.getAllByRole('button', { name: 'انتقال به پایین' })[0]
      ).toBeDisabled()
   })
   it('reports reorder failure', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn().mockResolvedValue(new Response('{}', { status: 500 }))
      )
      render(
         <BannersTable banners={items} order={order} hasActiveFilters={false} />
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'انتقال به پایین' })[0]
      )
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'ذخیرهٔ ترتیب انجام نشد. دوباره تلاش کنید.'
         )
      })
   })
   it('confirms deletion and refreshes', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('{}'))
      vi.stubGlobal('fetch', fetchMock)
      render(
         <BannersTable banners={items} order={order} hasActiveFilters={false} />
      )
      fireEvent.click(screen.getAllByRole('button', { name: 'حذف' })[0])
      fireEvent.click(
         await screen.findByRole('button', { name: 'تأیید و ادامه' })
      )
      await waitFor(() => {
         expect(toast.success).toHaveBeenCalledWith('بنر حذف شد.')
      })
      expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/banners/1')
      expect(routerMock.refresh).toHaveBeenCalled()
   })
   it('supports cancellation and reports delete errors', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn().mockResolvedValue(new Response('{}', { status: 500 }))
      )
      render(
         <BannersTable banners={items} order={order} hasActiveFilters={false} />
      )
      fireEvent.click(screen.getAllByRole('button', { name: 'حذف' })[0])
      fireEvent.click(await screen.findByRole('button', { name: 'انصراف' }))
      fireEvent.click(screen.getAllByRole('button', { name: 'حذف' })[0])
      fireEvent.click(
         await screen.findByRole('button', { name: 'تأیید و ادامه' })
      )
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'حذف بنر انجام نشد. دوباره تلاش کنید.'
         )
      })
   })
})

describe('banner list small-screen containment', () => {
   it('keeps the eight-column table for lg and up, cards below it', () => {
      const long = {
         ...b1,
         label: 'عنوان بسیار طولانی بنر '.repeat(6).trim(),
         categories: [
            { id: 'c1', title: 'دسته‌بندی با عنوان بسیار طولانی '.repeat(4) },
         ],
      }
      const { container } = render(
         <BannersTable
            banners={[long] as never}
            order={order}
            hasActiveFilters={false}
         />
      )

      /* The table's min-content (thumbnail + schedule + four actions) is
         far wider than a tablet, so it must not appear at `md` at all. */
      const table = container.querySelector('table')
      const wrapper = table?.parentElement
      expect(wrapper).toHaveClass('hidden', 'lg:block', 'overflow-x-auto')
      expect(wrapper).toHaveClass('max-w-full', 'min-w-0')
      expect(wrapper).not.toHaveClass('md:block')

      /* One explicit column: an implicit auto track sizes to the widest
         card's min-content and pushes the list past the viewport. */
      const cards = container.querySelector('ul')
      expect(cards).toHaveClass('grid', 'grid-cols-1', 'lg:hidden')
      expect(cards?.firstElementChild).toHaveClass('min-w-0')

      /* Four icon-sm actions need 156px; the sticky cell must say so
         instead of declaring w-24 around them. */
      const actionsCell = table?.querySelector('tbody td:last-child')
      expect(actionsCell).toHaveClass('w-40', 'min-w-40')
      const actionButtons = actionsCell?.querySelectorAll('button, a')
      expect(actionButtons).toHaveLength(4)
      for (const button of actionButtons ?? []) {
         expect(button).toHaveClass('h-9', 'w-9')
      }

      /* Long labels/categories truncate inside the table instead of
         widening it. */
      const label = table?.querySelector('tbody td span[title]')
      expect(label).toHaveClass('min-w-0', 'truncate')
   })

   it('gives the filter search its own row on phones', () => {
      render(<BannerFilters categories={[]} />)
      fireEvent.click(screen.getByRole('button', { name: 'فیلتر بنرها' }))
      const search = screen.getByLabelText('جستجوی عنوان بنر')
      expect(search.closest('label')).toHaveClass(
         'col-span-2',
         'sm:col-span-1',
         'min-w-0'
      )
      expect(search).toHaveClass('min-w-0')
   })
})
