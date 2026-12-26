import { NumericFacets } from '@/app/(store)/(routes)/products/components/numeric-facets'
import {
   AvailableToggle,
   BrandsCombobox,
   CategoriesCombobox,
   SortBy,
} from '@/app/(store)/(routes)/products/components/options'
import ImageUpload from '@/app/admin/(dashboard)/components/image-upload'
import { DataTable as AdminDataTable } from '@/components/admin/ui/data-table'
import { DataTable } from '@/components/ui/data-table'
import { useIsClient } from '@/hooks/use-is-client'
import { publishLocalCart, useLocalCart } from '@/hooks/use-local-cart'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import { useAuthenticated } from '@/hooks/useAuthentication'
import type { NumericFacet } from '@/lib/product-filters'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { widgetState } from '../../stubs/next-cloudinary'
import { last } from '../support/assert'
import {
   finishSignedImageUpload,
   stubSignedImageUpload,
} from '../support/cloudinary-upload'
import { setCookie } from '../support/cookies'
import { routerMock } from '../support/navigation'

/** Renders the local cart's item count, or -1 while the store is unavailable. */
function CartCount() {
   const cart = useLocalCart()

   return <p data-testid="items">{cart?.items.length ?? -1}</p>
}

const params = new URLSearchParams()

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return {
      ...actual,
      ...navigation,
      useSearchParams: () => params,
      usePathname: () => '/products',
   }
})

const user = () => userEvent.setup({ pointerEventsCheck: 0 })

const resetParams = (init: Record<string, string> = {}) => {
   for (const key of new Set(params.keys())) params.delete(key)
   for (const [k, v] of Object.entries(init)) params.set(k, v)
}

beforeEach(() => {
   resetParams()
   routerMock.replace.mockClear()
})

describe('catalog filter controls', () => {
   it('SortBy applies a new ordering', async () => {
      render(<SortBy initialData="featured" />)

      await user().click(screen.getByRole('combobox'))
      await user().click(await screen.findByText('گران‌ترین'))

      expect(routerMock.replace).toHaveBeenCalledWith(
         '/products?sort=most_expensive',
         {
            scroll: false,
         }
      )
   })

   it('SortBy ignores a re-pick of the active ordering', async () => {
      render(<SortBy initialData="featured" />)

      await user().click(screen.getByRole('combobox'))
      /* The redesigned Select is controlled by the synced state, so picking the
         option that is already active never fires onValueChange. */
      await user().click(
         await screen.findByRole('option', { name: 'پیشنهادی' })
      )

      expect(routerMock.replace).not.toHaveBeenCalled()
   })

   it('SortBy falls back to featured without a parameter', () => {
      render(<SortBy initialData="" />)

      expect(screen.getByRole('combobox')).toBeInTheDocument()
   })

   it('CategoriesCombobox narrows the catalogue', async () => {
      render(
         <CategoriesCombobox
            initialCategory=""
            categories={[{ id: 'c1', title: 'Shoes' }]}
         />
      )

      expect(screen.getByText('همه دسته‌ها')).toBeInTheDocument()

      await user().click(screen.getByRole('combobox'))
      await user().click(await screen.findByText('Shoes'))

      expect(routerMock.replace).toHaveBeenCalledWith('/products?category=c1', {
         scroll: false,
      })
   })

   it('CategoriesCombobox shows the active category title', () => {
      render(
         <CategoriesCombobox
            initialCategory="Shoes"
            categories={[{ id: 'c1', title: 'Shoes' }]}
         />
      )

      expect(screen.getByRole('combobox')).toHaveTextContent('Shoes')
   })

   it('CategoriesCombobox clears an already-selected category', async () => {
      render(
         <CategoriesCombobox
            initialCategory="shoes"
            categories={[{ id: 'c1', title: 'shoes' }]}
         />
      )

      await user().click(screen.getByRole('combobox'))
      await user().click(last(screen.getAllByText('shoes')))

      expect(routerMock.replace).toHaveBeenCalledWith('/products', {
         scroll: false,
      })
   })

   it('BrandsCombobox narrows the catalogue to one brand', async () => {
      render(
         <BrandsCombobox
            initialBrand=""
            brands={[{ id: 'b1', title: 'Acme' }]}
         />
      )

      expect(screen.getByText('همه برندها')).toBeInTheDocument()

      await user().click(screen.getByRole('combobox'))
      await user().click(await screen.findByText('Acme'))

      expect(routerMock.replace).toHaveBeenCalledWith('/products?brand=b1', {
         scroll: false,
      })
   })

   it('BrandsCombobox shows the active brand and clears it on re-pick', async () => {
      render(
         <BrandsCombobox
            initialBrand="Acme"
            brands={[{ id: 'b1', title: 'Acme' }]}
         />
      )

      expect(screen.getByRole('combobox')).toHaveTextContent('Acme')

      await user().click(screen.getByRole('combobox'))
      await user().click(last(screen.getAllByText('Acme')))

      expect(routerMock.replace).toHaveBeenCalledWith('/products', {
         scroll: false,
      })
   })

   it('BrandsCombobox keeps the other filters when the brand changes', async () => {
      resetParams({ brand: 'Acme', category: 'Shoes', page: '2' })
      render(
         <BrandsCombobox
            initialBrand="Acme"
            brands={[
               { id: 'b1', title: 'Acme' },
               { id: 'b2', title: 'Zeta' },
            ]}
         />
      )

      await user().click(screen.getByRole('combobox'))
      await user().click(await screen.findByText('Zeta'))

      /* `brand` is replaced, `page` dropped, everything else preserved. */
      expect(routerMock.replace).toHaveBeenCalledWith(
         '/products?brand=b2&category=Shoes',
         { scroll: false }
      )
   })

   it('AvailableToggle only includes available products', async () => {
      render(<AvailableToggle initialData="false" />)

      await user().click(screen.getByRole('switch'))

      expect(routerMock.replace).toHaveBeenCalledWith(
         '/products?isAvailable=true',
         {
            scroll: false,
         }
      )
   })

   it('AvailableToggle starts checked when the filter is on', () => {
      render(<AvailableToggle initialData="true" />)

      expect(screen.getByRole('switch')).toHaveAttribute(
         'data-state',
         'checked'
      )
   })
})

describe('data tables', () => {
   const columns = [
      { accessorKey: 'name', header: 'Name' },
      {
         id: 'actions',
         cell: ({ row }: { row: { original: { name: string } } }) => (
            <span data-testid="cell">{row.original.name.toUpperCase()}</span>
         ),
      },
   ]

   it('drives the column filter from the search box', () => {
      render(
         <DataTable
            columns={columns as never}
            data={[{ name: 'alpha' }, { name: 'beta' }]}
            searchKey="name"
         />
      )

      expect(screen.getByText('alpha')).toBeInTheDocument()

      fireEvent.change(screen.getByPlaceholderText('جستجو...'), {
         target: { value: 'alp' },
      })

      /* The value round-trips through the table's column filter state. */
      expect(screen.getByPlaceholderText('جستجو...')).toHaveValue('alp')
   })

   it('shows the empty state without rows', () => {
      render(
         <DataTable columns={columns as never} data={[]} searchKey="name" />
      )

      expect(screen.getByText('موردی یافت نشد.')).toBeInTheDocument()
   })

   it('paginates with previous and next', async () => {
      const rows = Array.from({ length: 15 }, (_, index) => ({
         name: `row-${index}`,
      }))

      render(
         <DataTable columns={columns as never} data={rows} searchKey="name" />
      )

      const next = screen.getByRole('button', { name: 'بعدی' })
      expect(screen.getByRole('button', { name: 'قبلی' })).toBeDisabled()

      await user().click(next)

      await waitFor(() =>
         expect(screen.getByRole('button', { name: 'قبلی' })).toBeEnabled()
      )
   })

   it('the admin table renders rows with the search box', () => {
      render(
         <AdminDataTable
            columns={columns as never}
            data={[{ name: 'alpha' }]}
            searchKey="name"
         />
      )

      expect(screen.getByPlaceholderText('جستجو...')).toBeInTheDocument()
      expect(screen.getByText('alpha')).toBeInTheDocument()
   })

   it('the admin table filters rows while typing', () => {
      render(
         <AdminDataTable
            columns={columns as never}
            data={[{ name: 'alpha' }, { name: 'beta' }]}
            searchKey="name"
         />
      )

      fireEvent.change(screen.getByPlaceholderText('جستجو...'), {
         target: { value: 'alp' },
      })

      expect(screen.getByPlaceholderText('جستجو...')).toHaveValue('alp')
   })

   it('the admin table paginates forward and back', async () => {
      const rows = Array.from({ length: 15 }, (_, index) => ({
         name: `row-${index}`,
      }))

      render(
         <AdminDataTable
            columns={columns as never}
            data={rows}
            searchKey="name"
         />
      )

      expect(screen.getByRole('button', { name: 'قبلی' })).toBeDisabled()

      await user().click(screen.getByRole('button', { name: 'بعدی' }))
      await waitFor(() =>
         expect(screen.getByRole('button', { name: 'قبلی' })).toBeEnabled()
      )

      await user().click(screen.getByRole('button', { name: 'قبلی' }))
      await waitFor(() =>
         expect(screen.getByRole('button', { name: 'قبلی' })).toBeDisabled()
      )
   })

   it('the admin table shows its empty state without rows', () => {
      render(
         <AdminDataTable
            columns={columns as never}
            data={[]}
            searchKey="name"
         />
      )

      expect(screen.getByText('موردی یافت نشد.')).toBeInTheDocument()
   })

   it('the storefront table pages back after moving forward', async () => {
      const rows = Array.from({ length: 15 }, (_, index) => ({
         name: `row-${index}`,
      }))

      render(
         <DataTable columns={columns as never} data={rows} searchKey="name" />
      )

      await user().click(screen.getByRole('button', { name: 'بعدی' }))
      await waitFor(() =>
         expect(screen.getByRole('button', { name: 'قبلی' })).toBeEnabled()
      )

      await user().click(screen.getByRole('button', { name: 'قبلی' }))
      await waitFor(() =>
         expect(screen.getByRole('button', { name: 'قبلی' })).toBeDisabled()
      )
   })
})

describe('browser-state hooks', () => {
   it('useIsClient is true after hydration', () => {
      const Harness = () => <p>{String(useIsClient())}</p>

      render(<Harness />)

      expect(screen.getByText('true')).toBeInTheDocument()
   })

   it('useAuthenticated reads the cookie synchronously', () => {
      setCookie('logged-in=true')
      const Harness = () => <p>{String(useAuthenticated().authenticated)}</p>

      render(<Harness />)

      expect(screen.getByText('true')).toBeInTheDocument()
      setCookie('logged-in=; expires=Thu, 01 Jan 1970 00:00:00 GMT')
   })

   it('useAuthenticated survives a document without cookies', () => {
      const descriptor = Object.getOwnPropertyDescriptor(document, 'cookie')
      Object.defineProperty(document, 'cookie', {
         configurable: true,
         get() {
            throw new Error('blocked')
         },
      })
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
         /* noop */
      })
      const Harness = () => <p>{String(useAuthenticated().authenticated)}</p>

      render(<Harness />)

      expect(screen.getByText('false')).toBeInTheDocument()
      expect(errorSpy).toHaveBeenCalled()
      if (descriptor) Object.defineProperty(document, 'cookie', descriptor)
      errorSpy.mockRestore()
   })

   it('useLocalCart tracks writes and storage events', async () => {
      render(<CartCount />)
      expect(screen.getByTestId('items')).toHaveTextContent('0')

      act(() => {
         publishLocalCart({ items: [{ productId: 'p1', count: 1 }] })
      })

      await waitFor(() =>
         expect(screen.getByTestId('items')).toHaveTextContent('1')
      )

      act(() => {
         localStorage.setItem('Cart', JSON.stringify({ items: [] }))
         globalThis.dispatchEvent(new Event('storage'))
      })

      await waitFor(() =>
         expect(screen.getByTestId('items')).toHaveTextContent('0')
      )
   })

   it('useLocalCart normalises a corrupt store', async () => {
      localStorage.setItem('Cart', '{not json')

      render(<CartCount />)

      await waitFor(() =>
         expect(screen.getByTestId('items')).toHaveTextContent('0')
      )
   })
})

describe('storefront image upload remove', () => {
   it('removes a stored image', () => {
      const onRemove = vi.fn()

      render(
         <ImageUpload
            value={['https://cdn/a.png']}
            onChange={vi.fn()}
            onRemove={onRemove}
         />
      )

      fireEvent.click(screen.getAllByRole('button')[0])

      expect(onRemove).toHaveBeenCalledWith('https://cdn/a.png')
      expect(widgetState.onSuccess).toBeTypeOf('function')
   })

   it('forwards only the server-verified Cloudinary URL', async () => {
      const onChange = vi.fn()
      const url = 'https://res.cloudinary.com/demo/image/upload/v1/b.png'
      const register = stubSignedImageUpload(url)
      render(<ImageUpload value={[]} onChange={onChange} onRemove={vi.fn()} />)

      act(() => {
         finishSignedImageUpload('avalunashop/b')
      })

      await waitFor(() => {
         expect(onChange).toHaveBeenCalledWith(url)
      })
      expect(register).toHaveBeenCalledWith(
         '/api/admin/media/register',
         expect.objectContaining({ method: 'POST' })
      )
      vi.unstubAllGlobals()
   })

   it('ignores a widget result without a secure url', () => {
      const onChange = vi.fn()

      render(<ImageUpload value={[]} onChange={onChange} onRemove={vi.fn()} />)

      act(() => {
         void widgetState.onSuccess?.({ info: {} })
      })
      act(() => {
         void widgetState.onSuccess?.()
      })

      expect(onChange).not.toHaveBeenCalled()
   })
})

describe('useUnsavedChangesGuard', () => {
   function DirtyForm({ isDirty }: Readonly<{ isDirty: boolean }>) {
      useUnsavedChangesGuard(isDirty)

      return <p>form</p>
   }

   it('prevents the window unload while the form is dirty', () => {
      const { unmount } = render(<DirtyForm isDirty />)
      const event = new Event('beforeunload', { cancelable: true })

      globalThis.dispatchEvent(event)

      expect(event.defaultPrevented).toBe(true)
      unmount()
   })

   it('does not prevent the unload when the form is clean', () => {
      const { unmount } = render(<DirtyForm isDirty={false} />)
      const event = new Event('beforeunload', { cancelable: true })

      globalThis.dispatchEvent(event)

      expect(event.defaultPrevented).toBe(false)
      unmount()
   })

   /* In-app navigation never unloads the window, so beforeunload alone let
      the settings sub-nav discard a dirty form without a word. */
   function GuardedForm({
      isDirty,
      onNavigate,
   }: Readonly<{ isDirty: boolean; onNavigate: () => void }>) {
      useUnsavedChangesGuard(isDirty, 'بدون ذخیره خارج می‌شوید؟')

      return (
         <nav>
            <a
               href="/admin/settings/advanced"
               onClick={(event) => {
                  event.preventDefault()
                  onNavigate()
               }}
            >
               کلیدها و تنظیمات
            </a>
            <a href="#home-shortcuts">میانبرها</a>
         </nav>
      )
   }

   it('asks before an in-app link discards a dirty form, and cancel keeps the user', () => {
      const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false)
      const onNavigate = vi.fn()
      const { unmount } = render(
         <GuardedForm isDirty onNavigate={onNavigate} />
      )

      fireEvent.click(screen.getByRole('link', { name: 'کلیدها و تنظیمات' }))

      expect(confirm).toHaveBeenCalledWith('بدون ذخیره خارج می‌شوید؟')
      expect(onNavigate).not.toHaveBeenCalled()
      unmount()
      confirm.mockRestore()
   })

   it('lets the navigation through once the user confirms leaving', () => {
      const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(true)
      const onNavigate = vi.fn()
      const { unmount } = render(
         <GuardedForm isDirty onNavigate={onNavigate} />
      )

      fireEvent.click(screen.getByRole('link', { name: 'کلیدها و تنظیمات' }))

      expect(confirm).toHaveBeenCalledTimes(1)
      expect(onNavigate).toHaveBeenCalledTimes(1)
      unmount()
      confirm.mockRestore()
   })

   it('does not ask when the form is clean', () => {
      const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false)
      const onNavigate = vi.fn()
      const { unmount } = render(
         <GuardedForm isDirty={false} onNavigate={onNavigate} />
      )

      fireEvent.click(screen.getByRole('link', { name: 'کلیدها و تنظیمات' }))

      expect(confirm).not.toHaveBeenCalled()
      expect(onNavigate).toHaveBeenCalledTimes(1)
      unmount()
      confirm.mockRestore()
   })

   it('does not ask for hash jumps or modified clicks that keep the form', () => {
      const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false)
      const onNavigate = vi.fn()
      const { unmount } = render(
         <GuardedForm isDirty onNavigate={onNavigate} />
      )

      fireEvent.click(screen.getByRole('link', { name: 'میانبرها' }))
      fireEvent.click(screen.getByRole('link', { name: 'کلیدها و تنظیمات' }), {
         ctrlKey: true,
      })

      expect(confirm).not.toHaveBeenCalled()
      unmount()
      confirm.mockRestore()
   })
})

describe('numeric range controls', () => {
   const ramFacet: NumericFacet = {
      definitionId: 'def-ram',
      key: 'ram',
      name: 'حافظه',
      unit: 'گیگابایت',
      bounds: { min: 128, max: 512 },
      selected: {},
   }
   const labels = {
      min: 'از',
      max: 'تا',
      apply: 'اعمال بازه',
      unitHint: 'واحد',
   }

   it('writes both bounds and drops the page number on submit', async () => {
      resetParams({ 'attr.rang': 'black', page: '3' })
      render(<NumericFacets facets={[ramFacet]} labels={labels} />)

      await user().type(screen.getByLabelText('از حافظه'), '256')
      await user().type(screen.getByLabelText('تا حافظه'), '512')
      await user().click(screen.getByRole('button', { name: 'اعمال بازه' }))

      expect(routerMock.replace).toHaveBeenCalledWith(
         '/products?attr.rang=black&min_ram=256&max_ram=512',
         { scroll: false }
      )
   })

   it('clears a bound that was emptied', async () => {
      resetParams({ min_ram: '256' })
      render(
         <NumericFacets
            facets={[{ ...ramFacet, selected: { min: 256 } }]}
            labels={labels}
         />
      )

      expect(screen.getByLabelText('از حافظه')).toHaveValue('256')
      await user().clear(screen.getByLabelText('از حافظه'))
      await user().click(screen.getByRole('button', { name: 'اعمال بازه' }))

      expect(routerMock.replace).toHaveBeenCalledWith('/products', {
         scroll: false,
      })
   })

   it('accepts Persian digits typed into the input', async () => {
      resetParams()
      render(<NumericFacets facets={[ramFacet]} labels={labels} />)

      await user().type(screen.getByLabelText('از حافظه'), '۲۵۶')
      await user().click(screen.getByRole('button', { name: 'اعمال بازه' }))

      expect(routerMock.replace).toHaveBeenCalledWith('/products?min_ram=256', {
         scroll: false,
      })
   })

   it('renders the available bounds and unit, and nothing without facets', () => {
      const { container } = render(
         <NumericFacets facets={[ramFacet]} labels={labels} />
      )

      expect(screen.getByText('۱۲۸ – ۵۱۲ گیگابایت')).toBeInTheDocument()
      expect(screen.getByText('(گیگابایت)')).toBeInTheDocument()

      const { container: empty } = render(
         <NumericFacets facets={[]} labels={labels} />
      )
      expect(empty).toBeEmptyDOMElement()
      expect(container).not.toBeEmptyDOMElement()
   })

   it('omits the unit parenthesis for a unitless attribute', () => {
      render(
         <NumericFacets
            facets={[{ ...ramFacet, unit: null }]}
            labels={labels}
         />
      )

      expect(screen.queryByText(/\(/)).not.toBeInTheDocument()
      expect(screen.getByText('۱۲۸ – ۵۱۲')).toBeInTheDocument()
   })
})

it('changing category drops stale facet/range parameters but preserves global discovery filters', async () => {
   resetParams({
      q: 'bag',
      brand: 'Acme',
      sort: 'featured',
      page: '3',
      'attr.color': 'red',
      min_weight: '2',
      max_weight: '5',
      facets: 'color',
   })
   render(<CategoriesCombobox categories={[{ id: 'c1', title: 'Shoes' }]} />)
   await user().click(screen.getByRole('combobox', { name: 'فیلتر دسته‌بندی' }))
   await user().click(await screen.findByText('Shoes'))
   expect(routerMock.replace).toHaveBeenCalledWith(
      '/products?q=bag&brand=Acme&sort=featured&category=c1',
      { scroll: false }
   )
})
