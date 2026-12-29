import { BannerForm } from '@/app/admin/(dashboard)/banners/components/banner-form'
import { BrandForm } from '@/app/admin/(dashboard)/brands/[brandId]/components/brand-form'
import { CategoryForm } from '@/app/admin/(dashboard)/categories/[categoryId]/components/category-form'
import ImageUpload from '@/app/admin/(dashboard)/components/image-upload'
import { ProductForm } from '@/app/admin/(dashboard)/products/[productId]/components/product-form'
import type { Brand, Category } from '@/generated/prisma/client'
import type { BannerWithIncludes, ProductWizardData } from '@/types/prisma'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { widgetState, widgetStateSuccessAll } from '../../stubs/next-cloudinary'
import { uploadMock } from '../../stubs/vercel-blob'
import { last, present } from '../support/assert'
import { chooseRadixOption } from '../support/radix-select'

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return {
      ...actual,
      ...navigation,
      useParams: () => ({
         bannerId: 'b1',
         brandId: 'br1',
         categoryId: 'c1',
         productId: 'p1',
      }),
   }
})

vi.mock('react-hot-toast', () => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}))

/* Radix locks body pointer-events while a select is open, which jsdom cannot
   recompute; the pointer-events check is disabled for these interactions. */
const user = () => userEvent.setup({ pointerEventsCheck: 0 })

/**
 * Complete fixtures for the three forms.
 *
 * These used to be three fields and an `as never`, which compiled because the
 * cast switched checking off. The cast hid a real mismatch: a `CategoryForm`
 * needs every column the database row has, and a partial object only worked
 * because React read the fields it happened to contain. Spelling the whole row
 * out means adding a column to the schema breaks these at the right place.
 */
const categoryRow = (over: Partial<Category> = {}): Category => ({
   id: 'c1',
   title: 'Shoes',
   description: null,
   image: null,
   parentId: null,
   sortOrder: 0,
   isActive: true,
   createdAt: new Date('2026-01-01T00:00:00Z'),
   updatedAt: new Date('2026-01-01T00:00:00Z'),
   ...over,
})

const bannerRow = (
   over: Partial<BannerWithIncludes> = {}
): BannerWithIncludes => ({
   id: 'b1',
   label: 'Sale',
   image: 'https://cdn/x.png',
   mobileImage: null,
   linkUrl: null,
   isActive: true,
   sortOrder: 0,
   categories: [],
   createdAt: new Date('2026-01-01T00:00:00Z'),
   updatedAt: new Date('2026-01-01T00:00:00Z'),
   ...over,
})

/* `ProductWizardData` is the shape the product page loads: the row plus its
   brand, categories, options, variants and attribute values. A hand-written
   literal here was missing most of that and carried a `categoryId` that does
   not exist — `Product` has no such column, categories are many-to-many. */
const brandRow = (over: Partial<Brand> = {}): Brand => ({
   id: 'br1',
   title: 'Acme',
   description: 'Shoes',
   logo: 'https://cdn/logo.png',
   ...over,
})

const productRow = (
   over: Partial<ProductWizardData> = {}
): ProductWizardData => ({
   id: 'p1',
   title: 'Runner',
   description: 'Fast',
   videoUrl: null,
   weightGrams: null,
   packagedWeightGrams: null,
   preparationDays: null,
   images: [],
   keywords: [],
   metadata: null,
   price: 20,
   discount: 0,
   stock: 3,
   status: 'PUBLISHED',
   isPhysical: true,
   isAvailable: true,
   isFeatured: false,
   isFastDelivery: false,
   brandId: 'br1',
   brand: brandRow(),
   categories: [],
   options: [],
   variants: [],
   attributeValues: [],
   createdAt: new Date('2026-01-01T00:00:00Z'),
   updatedAt: new Date('2026-01-01T00:00:00Z'),
   ...over,
})

/** The one file input the Blob branch renders; throws if it is missing. */
const blobFileInput = (): HTMLInputElement => {
   const found = document.querySelector<HTMLInputElement>('input[type="file"]')
   if (!found) throw new Error('no file input rendered')

   return found
}

/** Picks a file in that input, the way the browser does. */
const pickFile = (name = 'photo.png', type = 'image/png') => {
   const file = new File(['bytes'], name, { type })
   fireEvent.change(blobFileInput(), { target: { files: [file] } })

   return file
}

/* The wizard's specs step loads attribute definitions — that endpoint answers
   with an array, the uploader's probe with its destinations, every other form
   with {}. A form with an image field cannot be submitted without one, so the
   default probe answer describes the deployment these tests were written
   against: Cloudinary configured. */
function spyResponse(url: string, ok: boolean): Response {
   if (url.includes('/api/admin/attributes')) return Response.json([])
   if (url.includes('/api/admin/uploads/sources')) {
      return Response.json({ blob: false, cloudinary: true })
   }
   if (url.includes('/api/admin/media/register')) {
      return Response.json({
         url: 'https://res.cloudinary.com/demo/image/upload/v1/avalunashop/x.png',
      })
   }

   return new Response('{}', { status: ok ? 200 : 500 })
}

const fetchSpy = (ok = true) =>
   vi.fn((url: string, _init?: RequestInit) =>
      Promise.resolve(spyResponse(url, ok))
   )

/* A deployment with a Blob store: the panel must show the Blob buttons. */
const fetchWithBlobSpy = (cloudinary = false) =>
   vi.fn((url: string, init?: RequestInit) =>
      Promise.resolve(
         url.includes('/api/admin/uploads/sources')
            ? Response.json({ blob: true, cloudinary })
            : fetchSpy()(url, init)
      )
   )

/* The uploader asks the server which destinations exist before it draws a
   button, so a test that renders it must wait for that answer to land. */
const waitForUploader = () =>
   waitFor(() => {
      expect(
         screen.getAllByRole('button', { name: /بارگذاری تصویر/ }).length
      ).toBeGreaterThan(0)
   })

beforeEach(() => {
   widgetState.opens = 0
   widgetState.onSuccess = undefined
   widgetState.successes = []
})

describe('admin BannerForm', () => {
   it('creates a banner and returns to the list', async () => {
      const fetchMock = present(fetchSpy())
      vi.stubGlobal('fetch', fetchMock)
      const { toast } = await import('react-hot-toast')

      render(<BannerForm initialData={null} />)

      expect(
         screen.getByRole('heading', { name: 'ایجاد بنر' })
      ).toBeInTheDocument()

      await user().type(
         screen.getByPlaceholderText('مثلاً حراج زمستانه'),
         'Sale'
      )
      await user().click(screen.getByRole('button', { name: /بعدی: تصاویر/ }))

      /* The image field is driven by the (stubbed) upload widget. */
      await act(async () => {
         await widgetStateSuccessAll({
            info: {
               public_id: 'avalunashop/x',
               version: 1,
               signature: 'a'.repeat(40),
            },
         })
      })

      await user().click(
         screen.getByRole('button', { name: /بعدی: نمایش و زمان‌بندی/ })
      )
      await user().click(
         screen.getByRole('button', { name: /بعدی: پیش‌نمایش و انتشار/ })
      )
      await user().click(screen.getByRole('button', { name: 'انتشار بنر' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalled()
      })
      expect(fetchMock.mock.calls.map((call) => call[0])).toContain(
         '/api/admin/banners'
      )
      expect(toast.success).toHaveBeenCalledWith('بنر ایجاد شد.')
      vi.unstubAllGlobals()
   })

   it('patches an existing banner', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(<BannerForm initialData={bannerRow()} />)

      expect(screen.getByText('ویرایش بنر')).toBeInTheDocument()

      await user().click(
         screen.getByRole('button', { name: /پیش‌نمایش و انتشار/ })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/banners/b1',
            expect.objectContaining({ method: 'PATCH' })
         )
      })
      vi.unstubAllGlobals()
   })

   it('deletes an existing banner after confirmation', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)
      const { toast } = await import('react-hot-toast')

      render(<BannerForm initialData={bannerRow()} />)

      const destructive = present(
         screen
            .getAllByRole('button')
            .find((button) => button.className.includes('destructive'))
      )
      await user().click(destructive)

      await waitFor(() => {
         expect(
            screen.getByRole('button', { name: 'تأیید و ادامه' })
         ).toBeInTheDocument()
      })
      await user().click(screen.getByRole('button', { name: 'تأیید و ادامه' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/banners/b1',
            expect.objectContaining({ method: 'DELETE' })
         )
      })
      expect(toast.success).toHaveBeenCalledWith('بنر حذف شد.')
      vi.unstubAllGlobals()
   })

   it('reports a failed delete', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => {
            return Promise.reject(new Error('nope'))
         })
      )
      const { toast } = await import('react-hot-toast')
      vi.spyOn(console, 'error').mockImplementation(() => {
         /* noop */
      })

      render(<BannerForm initialData={bannerRow()} />)

      await user().click(
         present(
            screen
               .getAllByRole('button')
               .find((button) => button.className.includes('destructive'))
         )
      )
      await user().click(screen.getByRole('button', { name: 'تأیید و ادامه' }))

      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'حذف بنر انجام نشد. دوباره تلاش کنید.'
         )
      })
      vi.unstubAllGlobals()
   })
})

describe('admin BrandForm', () => {
   it('creates a brand', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(<BrandForm initialData={null} />)

      expect(
         screen.getByRole('heading', { name: 'ایجاد برند' })
      ).toBeInTheDocument()

      await user().type(screen.getByPlaceholderText('نام برند'), 'Acme')
      await user().type(screen.getByPlaceholderText('توضیحات برند'), 'Shoes')
      await user().click(screen.getByRole('button', { name: /ادامه: تصویر/ }))
      await screen.findByRole('button', { name: 'بارگذاری تصویر' })
      await user().click(
         screen.getByRole('button', { name: /ادامه: بازبینی و ذخیره/ })
      )
      await user().click(screen.getByRole('button', { name: 'ایجاد برند' }))

      await waitFor(() => {
         expect(fetchMock.mock.calls.map((call) => call[0])).toContain(
            '/api/admin/brands'
         )
      })
      vi.unstubAllGlobals()
   })

   it('explains each brand field instead of leaving it bare', async () => {
      vi.stubGlobal('fetch', fetchSpy())

      render(<BrandForm initialData={null} />)

      expect(
         screen.getByText(
            'همین نام در فهرست برندها و کنار محصولات دیده می‌شود.'
         )
      ).toBeInTheDocument()
      expect(
         screen.getByText('اختیاری؛ یک یا دو جمله دربارهٔ برند.')
      ).toBeInTheDocument()
      await user().type(screen.getByPlaceholderText('نام برند'), 'Acme')
      await user().click(screen.getByRole('button', { name: /ادامه: تصویر/ }))
      await screen.findByRole('button', { name: 'بارگذاری تصویر' })
      expect(
         screen.getByText(
            'مربع ۵۱۲×۵۱۲ پیکسل پیشنهاد می‌شود؛ PNG با پس‌زمینهٔ شفاف بهتر دیده می‌شود. لوگو در فروشگاه روی پلاک سفید و بدون برش نمایش داده می‌شود.'
         )
      ).toBeInTheDocument()
      expect(
         screen.getByRole('button', { name: 'کتابخانهٔ رسانه' })
      ).toBeInTheDocument()

      vi.unstubAllGlobals()
   })

   it('refuses a brand name that is only whitespace', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(<BrandForm initialData={null} />)

      /* Two spaces pass a bare `min(2)` and then reach the API, which trims
         and rejects them — the user gets a generic failure for something the
         form could have caught. `trim()` runs first now. */
      await user().type(screen.getByPlaceholderText('نام برند'), ' '.repeat(3))
      await user().click(screen.getByRole('button', { name: /ادامه: تصویر/ }))

      expect(
         fetchMock.mock.calls.some(([url]) => url === '/api/admin/brands')
      ).toBe(false)
      vi.unstubAllGlobals()
   })

   it('patches an existing brand', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(<BrandForm initialData={brandRow()} />)

      expect(screen.getByText('ویرایش برند')).toBeInTheDocument()
      await user().click(
         screen.getByRole('button', { name: /بازبینی و ذخیره/ })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/brands/br1',
            expect.objectContaining({ method: 'PATCH' })
         )
      })
      vi.unstubAllGlobals()
   })

   it('reports non-OK brand save and delete responses', async () => {
      const fetchMock = fetchSpy(false)
      vi.stubGlobal('fetch', fetchMock)
      const { toast } = await import('react-hot-toast')

      render(
         <BrandForm
            initialData={{
               id: 'br1',
               title: 'Acme',
               description: 'Shoes',
               logo: '',
            }}
         />
      )

      await user().click(
         screen.getByRole('button', { name: /بازبینی و ذخیره/ })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'خطایی رخ داد. دوباره تلاش کنید.'
         )
      })

      const destructive = present(
         screen
            .getAllByRole('button')
            .find((button) => button.className.includes('destructive'))
      )
      await user().click(destructive)
      await user().click(
         await screen.findByRole('button', { name: 'تأیید و ادامه' })
      )
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'ابتدا مطمئن شوید هیچ محصولی از این برند استفاده نمی‌کند.'
         )
      })
      vi.unstubAllGlobals()
   })

   it('deletes a brand', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(
         <BrandForm
            initialData={{
               id: 'br1',
               title: 'Acme',
               description: 'Shoes',
               logo: 'https://cdn/l.png',
            }}
         />
      )

      await user().click(
         present(
            screen
               .getAllByRole('button')
               .find((button) => button.className.includes('destructive'))
         )
      )
      await user().click(screen.getByRole('button', { name: 'تأیید و ادامه' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/brands/br1',
            expect.objectContaining({ method: 'DELETE' })
         )
      })
      vi.unstubAllGlobals()
   })
})

describe('admin CategoryForm', () => {
   it('creates a category with a description', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(<CategoryForm initialData={null} />)

      expect(
         screen.getByRole('heading', { name: 'ایجاد دسته‌بندی' })
      ).toBeInTheDocument()

      await user().type(screen.getByPlaceholderText('نام دسته‌بندی'), 'Shoes')
      await user().type(
         screen.getByPlaceholderText('توضیحات دسته‌بندی'),
         'Everyday shoes'
      )

      await user().click(screen.getByRole('button', { name: 'ادامه: نمایش' }))
      await user().click(
         screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
      )
      await user().click(
         screen.getByRole('button', { name: 'ایجاد دسته‌بندی' })
      )

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalled()
      })
      const save = fetchMock.mock.calls.find(
         (call) => call[0] === '/api/admin/categories'
      )
      expect(save).toBeDefined()
      expect(
         JSON.parse(present(present(save)[1]).body as string)
      ).toMatchObject({
         title: 'Shoes',
         description: 'Everyday shoes',
      })
      vi.unstubAllGlobals()
   })

   it('renders an empty description when the category stores null', () => {
      /* `description` is nullable in the schema; the input is not. */
      render(<CategoryForm initialData={categoryRow()} />)

      expect(screen.queryByDisplayValue('null')).not.toBeInTheDocument()
   })

   it('patches an existing category', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(<CategoryForm initialData={categoryRow({ description: 'b1' })} />)

      expect(screen.getByText('ویرایش دسته‌بندی')).toBeInTheDocument()
      await user().click(
         screen.getByRole('button', { name: 'بازبینی و ذخیره' })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/categories/c1',
            expect.objectContaining({ method: 'PATCH' })
         )
      })
      vi.unstubAllGlobals()
   })

   it('reports non-OK category save and delete responses', async () => {
      const fetchMock = fetchSpy(false)
      vi.stubGlobal('fetch', fetchMock)
      const { toast } = await import('react-hot-toast')

      render(<CategoryForm initialData={categoryRow({ description: 'b1' })} />)

      await user().click(
         screen.getByRole('button', { name: 'بازبینی و ذخیره' })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'خطایی رخ داد. دوباره تلاش کنید.'
         )
      })

      const destructive = present(
         screen
            .getAllByRole('button')
            .find((button) => button.className.includes('destructive'))
      )
      await user().click(destructive)
      await user().click(
         await screen.findByRole('button', { name: 'تأیید و ادامه' })
      )
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'ابتدا مطمئن شوید هیچ محصولی در این دسته‌بندی قرار ندارد.'
         )
      })
      vi.unstubAllGlobals()
   })

   it('hides the edited subtree in the parent select of a nested node', async () => {
      const tree = [
         {
            id: 'r0',
            parentId: null,
            sortOrder: 0,
            title: 'ریشهٔ بازدید',
            depth: 0,
            productCount: 0,
            isActive: true,
            children: [
               {
                  id: 'd1',
                  parentId: 'r0',
                  sortOrder: 0,
                  title: 'شاخهٔ خالی',
                  depth: 1,
                  productCount: 0,
                  isActive: true,
                  children: [],
               },
            ],
         },
         {
            id: 'r1',
            parentId: null,
            sortOrder: 1,
            title: 'ریشه',
            depth: 0,
            productCount: 0,
            isActive: true,
            children: [
               {
                  id: 'c1',
                  parentId: 'r1',
                  sortOrder: 0,
                  title: 'والد',
                  depth: 1,
                  productCount: 0,
                  isActive: true,
                  children: [
                     {
                        id: 'gc1',
                        parentId: 'c1',
                        sortOrder: 0,
                        title: 'فرزند',
                        depth: 2,
                        productCount: 0,
                        isActive: true,
                        children: [],
                     },
                  ],
               },
               {
                  id: 'c2',
                  parentId: 'r1',
                  sortOrder: 1,
                  title: 'برادر',
                  depth: 1,
                  productCount: 0,
                  isActive: true,
                  children: [],
               },
            ],
         },
      ] as never[]

      render(
         <CategoryForm
            initialData={categoryRow({
               title: 'والد',
               description: 'd',
               parentId: 'r1',
            })}
            tree={tree as never}
         />
      )

      /* c1 and its child are hidden; the unrelated subtree stays offered. */
      await user().click(screen.getByRole('combobox', { name: 'دستهٔ والد' }))
      const options = await screen.findAllByRole('option')

      expect(options.map((option) => option.textContent)).toEqual([
         'بدون والد (دستهٔ اصلی)',
         'ریشهٔ بازدید',
         '— شاخهٔ خالی',
         'ریشه',
         '— برادر',
      ])
      vi.unstubAllGlobals()
   })

   it('moves the category to the root by picking the root option', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)
      const tree = [
         {
            id: 'r1',
            parentId: null,
            sortOrder: 0,
            title: 'ریشه',
            depth: 0,
            productCount: 0,
            isActive: true,
            children: [
               {
                  id: 'c1',
                  parentId: 'r1',
                  sortOrder: 0,
                  title: 'فرزند',
                  depth: 1,
                  productCount: 0,
                  isActive: true,
                  children: [],
               },
            ],
         },
      ] as never[]

      render(
         <CategoryForm
            initialData={categoryRow({
               title: 'فرزند',
               description: 'd',
               parentId: 'r1',
            })}
            tree={tree as never}
         />
      )

      await user().click(screen.getByRole('combobox', { name: 'دستهٔ والد' }))
      await user().click(
         await screen.findByRole('option', { name: 'بدون والد (دستهٔ اصلی)' })
      )
      await user().click(screen.getByRole('combobox', { name: 'دستهٔ والد' }))
      await user().click(await screen.findByRole('option', { name: 'ریشه' }))
      await user().click(screen.getByRole('combobox', { name: 'دستهٔ والد' }))
      await user().click(
         await screen.findByRole('option', { name: 'بدون والد (دستهٔ اصلی)' })
      )
      await user().click(
         screen.getByRole('button', { name: 'بازبینی و ذخیره' })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalled()
      })
      const save = fetchMock.mock.calls.find(
         (call) => call[0] === '/api/admin/categories/c1'
      )
      expect(save).toBeDefined()
      expect(
         JSON.parse(present(present(save)[1]).body as string).parentId
      ).toBeNull()
      vi.unstubAllGlobals()
   })

   it('shows the cycle toast when the API reports CATEGORY_CYCLE', async () => {
      const fetchMock = vi.fn(() =>
         Promise.resolve(
            Response.json({ message: 'CATEGORY_CYCLE' }, { status: 400 })
         )
      )
      vi.stubGlobal('fetch', fetchMock)
      const { toast } = await import('react-hot-toast')

      render(
         <CategoryForm
            initialData={categoryRow({
               title: 'Shoes',
               description: 'b1',
               parentId: null,
            })}
         />
      )

      await user().click(
         screen.getByRole('button', { name: 'بازبینی و ذخیره' })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'یک دسته‌بندی نمی‌تواند فرزندِ زیر‌دستهٔ خودش شود.'
         )
      })
      vi.unstubAllGlobals()
   })

   it('reports a non-JSON error response generically', async () => {
      const fetchMock = vi.fn(() =>
         Promise.resolve(
            new Response('<html>oops</html>', {
               status: 500,
               headers: { 'Content-Type': 'text/html' },
            })
         )
      )
      vi.stubGlobal('fetch', fetchMock)
      const { toast } = await import('react-hot-toast')

      render(
         <CategoryForm
            initialData={categoryRow({
               title: 'Shoes',
               description: 'b1',
               parentId: null,
            })}
         />
      )

      await user().click(
         screen.getByRole('button', { name: 'بازبینی و ذخیره' })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'خطایی رخ داد. دوباره تلاش کنید.'
         )
      })
      vi.unstubAllGlobals()
   })

   it('deletes a category', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(<CategoryForm initialData={categoryRow({ description: 'b1' })} />)

      await user().click(
         present(
            screen
               .getAllByRole('button')
               .find((button) => button.className.includes('destructive'))
         )
      )
      await user().click(screen.getByRole('button', { name: 'تأیید و ادامه' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/categories/c1',
            expect.objectContaining({ method: 'DELETE' })
         )
      })
      vi.unstubAllGlobals()
   })
})

describe('admin ProductForm', () => {
   /* Typed rows, not `as never`: the picker reads `title` and `id`, and a
      partial object only worked because the cast turned checking off. */
   const categories = [categoryRow()]
   const brands = [brandRow()]

   it('creates a product', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(
         <ProductForm
            categories={categories}
            brands={brands}
            initialData={null}
         />
      )

      expect(
         screen.getByRole('heading', { name: 'ایجاد محصول' })
      ).toBeInTheDocument()

      /* Wizard: basic → media → pricing → organization → specs → variants →
         review. */
      await user().clear(screen.getByPlaceholderText('عنوان محصول'))
      await user().type(screen.getByPlaceholderText('عنوان محصول'), 'Runner')
      await user().click(screen.getAllByRole('combobox')[0])
      await user().click(last(screen.getAllByText('Acme')))

      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      await user().clear(screen.getByPlaceholderText('۲۵۰٬۰۰۰'))
      await user().type(screen.getByPlaceholderText('۲۵۰٬۰۰۰'), '20')

      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      await user().click(screen.getByRole('checkbox', { name: 'Shoes' }))

      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      /* organization → specs (the definitions fetch fires here) → variants →
         review. */
      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      await user().click(screen.getByRole('button', { name: 'ذخیره و انتشار' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalled()
      })
      /* Call #0 is the specs step's definitions fetch; the save is last. */
      expect(last(fetchMock.mock.calls)[0]).toBe('/api/admin/products')
      vi.unstubAllGlobals()
   })

   it('renders an empty description when the product stores null', () => {
      render(
         <ProductForm
            categories={categories}
            brands={brands}
            initialData={productRow({ description: null, images: [] })}
         />
      )

      expect(screen.queryByDisplayValue('null')).not.toBeInTheDocument()
   })

   it('patches an existing product', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(
         <ProductForm
            categories={categories}
            brands={brands}
            initialData={productRow({
               images: ['https://cdn/p.png'],
               categories: [categoryRow()],
            })}
         />
      )

      expect(screen.getByText('ویرایش محصول')).toBeInTheDocument()

      /* Walk the wizard to the review step; the save button lives there.
         Six steps since T5 split «تنوع‌ها» out of «مشخصات». */
      for (let index = 0; index < 6; index += 1) {
         await user().click(screen.getByRole('button', { name: /^بعدی: / }))
         await waitFor(() => {
            expect(
               screen.queryAllByRole('button', { name: /^بعدی: / })
            ).toHaveLength(index === 5 ? 0 : 1)
         })
      }
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/products/p1',
            expect.objectContaining({ method: 'PATCH' })
         )
      })
      vi.unstubAllGlobals()
   })

   it('handles non-OK save/delete and archived product deletion on ProductForm', async () => {
      const { toast } = await import('react-hot-toast')
      const queued = vi
         .fn()
         /* 1 — brand quick-create */
         .mockResolvedValueOnce(
            Response.json({ id: 'br2', title: 'Nova', created: true })
         )
         /* 2 — the category quick-create network failure */
         .mockRejectedValueOnce(new Error('offline'))
         /* 2b — the category quick-create success */
         .mockResolvedValueOnce(
            Response.json({ id: 'c3', title: 'Hats', created: true })
         )
         /* 3, 4 — the save POST and the definitions GET fail */
         .mockResolvedValueOnce(new Response('{}', { status: 500 }))
         .mockResolvedValueOnce(new Response('{}', { status: 500 }))
         /* 5 — the first delete attempt fails */
         .mockResolvedValueOnce(new Response('{}', { status: 500 }))
         /* 6 — the archived delete */
         .mockResolvedValueOnce(
            Response.json({ archived: true }, { status: 200 })
         )
      /* The uploader's own probe is not one of the numbered steps above; it
         answers from the side so the queue keeps its original meaning. */
      const fetchMock = vi.fn((url: string, init?: RequestInit) =>
         url.includes('/api/admin/uploads/sources')
            ? Promise.resolve(Response.json({ blob: false, cloudinary: true }))
            : queued(url, init)
      )
      vi.stubGlobal('fetch', fetchMock)

      render(
         <ProductForm
            categories={categories}
            brands={brands}
            initialData={productRow({ categories: [] })}
         />
      )

      /* Quick-creating a brand calls onBrandCreated → router.refresh. */
      await user().click(screen.getByRole('button', { name: /برند جدید/ }))
      await user().type(await screen.findByLabelText('نام برند'), 'Nova')
      await user().click(
         screen.getByRole('button', { name: 'ساخت و انتخاب برند' })
      )
      await waitFor(() => {
         expect(toast.success).toHaveBeenCalledWith(
            'برند ایجاد شد و انتخاب شد.'
         )
      })

      for (let index = 0; index < 3; index += 1) {
         await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      }
      /* The organisation step requires one category before review unlocks. */
      await user().click(screen.getByRole('checkbox', { name: 'Shoes' }))
      /* A network failure in the category quick-create dialog toasts too. */
      await user().click(screen.getByRole('button', { name: /دسته‌بندی جدید/ }))
      await user().type(await screen.findByLabelText('عنوان'), 'Hats')
      await user().click(screen.getByRole('button', { name: 'ایجاد' }))
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalled()
      })
      /* The dialog stays open with the rejected value. */
      await user().click(screen.getByRole('button', { name: 'انصراف' }))
      /* A successful category quick-create runs onCategoryCreated →
         router.refresh and checks the new id. */
      await user().click(screen.getByRole('button', { name: /دسته‌بندی جدید/ }))
      await user().type(await screen.findByLabelText('عنوان'), 'Hats')
      await user().click(screen.getByRole('button', { name: 'ایجاد' }))
      await waitFor(() => {
         expect(toast.success).toHaveBeenCalledWith(
            'دسته‌بندی ایجاد شد و انتخاب شد.'
         )
      })
      /* organization → specs (the definitions fetch eats the first 500) */
      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      /* specs → variants → review: the last «بعدی» lands on the review
         step, whose footer is the save button itself. */
      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      await user().click(screen.getByRole('button', { name: /^بعدی: / }))
      await user().click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'خطایی رخ داد. دوباره تلاش کنید.'
         )
      })

      /* Delete sits behind the header's ⋯ menu; the confirm button names the
         action. A rejected delete stays on the page with the generic error. */
      const openDelete = async () => {
         await user().click(
            screen.getByRole('button', { name: 'عملیات بیشتر' })
         )
         await user().click(screen.getByRole('menuitem', { name: /حذف محصول/ }))
      }

      await openDelete()
      await user().click(
         await screen.findByRole('button', {
            name: 'حذف محصول',
            hidden: true,
         })
      )
      await waitFor(() => {
         expect(toast.error).toHaveBeenCalledWith(
            'خطایی رخ داد. دوباره تلاش کنید.'
         )
      })

      await openDelete()
      await user().click(
         await screen.findByRole('button', {
            name: 'حذف محصول',
            hidden: true,
         })
      )
      await waitFor(() => {
         expect(toast.success).toHaveBeenCalledWith(
            'محصول برای حفظ سوابق سفارش‌ها بایگانی شد.'
         )
      })
      vi.unstubAllGlobals()
   })

   it('deletes a product', async () => {
      const fetchMock = fetchSpy()
      vi.stubGlobal('fetch', fetchMock)

      render(
         <ProductForm
            categories={categories}
            brands={brands}
            initialData={productRow({ categories: [categoryRow()] })}
         />
      )

      /* Delete lives behind the header's ⋯ menu now, and the confirm button
         names the action instead of saying «تأیید و ادامه». */
      await user().click(screen.getByRole('button', { name: 'عملیات بیشتر' }))
      await user().click(screen.getByRole('menuitem', { name: /حذف محصول/ }))
      await user().click(
         screen.getByRole('button', { name: 'حذف محصول', hidden: true })
      )

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/products/p1',
            expect.objectContaining({ method: 'DELETE' })
         )
      })
      vi.unstubAllGlobals()
   })
})

describe('ImageUpload widgets', () => {
   it('lists the current images and removes one', () => {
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
      return Promise.resolve()
   })

   it('uses only the server-registered Cloudinary URL and ignores incomplete widget results', async () => {
      const onChange = vi.fn()
      vi.stubGlobal(
         'fetch',
         vi.fn((url: string) =>
            Promise.resolve(
               url.includes('/api/admin/uploads/sources')
                  ? Response.json({ blob: false, cloudinary: true })
                  : Response.json({
                       url: 'https://res.cloudinary.com/demo/image/upload/v1/new.png',
                    })
            )
         )
      )

      render(<ImageUpload value={[]} onChange={onChange} onRemove={vi.fn()} />)

      await waitForUploader()
      fireEvent.click(screen.getByRole('button', { name: /بارگذاری تصویر/i }))
      expect(widgetState.opens).toBe(1)

      await act(async () => {
         await widgetState.onSuccess?.({
            info: { secure_url: 'https://cdn/evil.svg' },
         })
      })
      expect(onChange).not.toHaveBeenCalled()

      await act(async () => {
         await widgetState.onSuccess?.({
            info: {
               public_id: 'avalunashop/new',
               version: 1,
               signature: 'a'.repeat(40),
            },
         })
      })
      expect(onChange).toHaveBeenCalledWith(
         'https://res.cloudinary.com/demo/image/upload/v1/new.png'
      )
   })

   it('ignores a result without a secure url', async () => {
      const onChange = vi.fn()
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            Promise.resolve(Response.json({ blob: false, cloudinary: true }))
         )
      )

      render(<ImageUpload value={[]} onChange={onChange} onRemove={vi.fn()} />)

      await waitForUploader()

      await act(async () => {
         await widgetState.onSuccess?.({ info: {} })
         await widgetState.onSuccess?.()
      })

      expect(onChange).not.toHaveBeenCalled()
   })

   it.each([
      ['admin', ImageUpload],
      ['storefront', ImageUpload],
   ])(
      'renders a disabled button instead of crashing when no store is configured (%s widget)',
      async (_label, Widget) => {
         vi.stubGlobal(
            'fetch',
            vi.fn(() =>
               Promise.resolve(
                  Response.json({ blob: false, cloudinary: false })
               )
            )
         )

         try {
            render(<Widget value={[]} onChange={vi.fn()} onRemove={vi.fn()} />)

            const fallback = await screen.findByRole('button', {
               name: /آپلود تصویر غیرفعال/,
            })
            expect(fallback).toBeDisabled()
            expect(fallback).toHaveAttribute(
               'title',
               'BLOB_READ_WRITE_TOKEN | NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME'
            )
            expect(widgetState.opens).toBe(0)
         } finally {
            vi.unstubAllEnvs()
         }
      }
   )

   describe('Vercel Blob', () => {
      const blobUrl =
         'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png'

      afterEach(() => {
         vi.unstubAllEnvs()
      })

      it('offers Blob when its token exists, even with no Cloudinary cloud', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())
         uploadMock.mockResolvedValue({ url: blobUrl })

         const onChange = vi.fn()
         render(
            <ImageUpload value={[]} onChange={onChange} onRemove={vi.fn()} />
         )
         await waitForUploader()

         pickFile()

         await waitFor(() => {
            expect(onChange).toHaveBeenCalledWith(blobUrl)
         })
         expect(uploadMock).toHaveBeenCalledTimes(1)
         /* The key was built in the browser and sent whole-file, not base64. */
         const [pathname, file, options] = uploadMock.mock.calls[0]
         expect(String(pathname).startsWith('avalunashop/')).toBe(true)
         expect(String(pathname).endsWith('.png')).toBe(true)
         expect(file).toBeInstanceOf(File)
         expect(options).toMatchObject({
            access: 'public',
            handleUploadUrl: '/api/admin/uploads/blob',
         })
      })

      it('shows a picker when both destinations exist, and Blob is the default', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy(true))

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         expect(screen.getByLabelText('مقصد آپلود')).toBeInTheDocument()
         expect(document.querySelector('input[type="file"]')).not.toBeNull()
      })

      it('switches to Cloudinary from the picker', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy(true))

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         await chooseRadixOption(
            user(),
            screen.getByRole('combobox', { name: 'مقصد آپلود' }),
            'Cloudinary'
         )

         /* The Blob file input is gone; the widget's button is what remains. */
         expect(document.querySelector('input[type="file"]')).toBeNull()
         fireEvent.click(screen.getByRole('button', { name: /بارگذاری تصویر/ }))
         expect(widgetState.opens).toBe(1)
      })

      it('reports a refusal from the route instead of silently doing nothing', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())
         uploadMock.mockRejectedValue(
            new Error('BLOB_CREDENTIALS_NOT_CONFIGURED')
         )

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         pickFile()

         expect(await screen.findByRole('alert')).toHaveTextContent(
            'Blob هنوز به این پروژه وصل نشده است'
         )
      })

      it('refuses a file that is too large before any request', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         const big = new File(['x'], 'big.png', { type: 'image/png' })
         Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 })
         fireEvent.change(blobFileInput(), { target: { files: [big] } })

         expect(await screen.findByRole('alert')).toHaveTextContent(
            'حجم تصویر بیشتر از حد مجاز است'
         )
         expect(uploadMock).not.toHaveBeenCalled()
      })

      it('reports a generic failure when the SDK throws something opaque', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())
         uploadMock.mockRejectedValue('not an Error')

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         pickFile()

         expect(await screen.findByRole('alert')).toHaveTextContent(
            'آپلود انجام نشد'
         )
      })

      it('reports the unsupported-format refusal from the route', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())
         uploadMock.mockRejectedValue(new Error('UNSUPPORTED_IMAGE_FORMAT'))

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         pickFile()

         expect(await screen.findByRole('alert')).toHaveTextContent(
            'فرمت این تصویر پشتیبانی نمی‌شود'
         )
      })

      it('opens the file picker from the button', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         const click = vi.spyOn(blobFileInput(), 'click')

         fireEvent.click(screen.getByRole('button', { name: /بارگذاری تصویر/ }))

         expect(click).toHaveBeenCalledTimes(1)
      })

      it('sends no contentType when the browser typed the file as empty', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())
         uploadMock.mockResolvedValue({
            url: 'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png',
         })

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         pickFile('photo.png', '')

         await waitFor(() => {
            expect(uploadMock).toHaveBeenCalledTimes(1)
         })
         const options = uploadMock.mock.calls[0][2]
         expect(options).toMatchObject({ contentType: undefined })
      })

      it('ignores a cancelled picker, which fires change with no file', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())

         render(
            <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
         )

         await waitForUploader()

         fireEvent.change(blobFileInput(), { target: { files: [] } })

         expect(uploadMock).not.toHaveBeenCalled()
         expect(screen.queryByRole('alert')).toBeNull()
      })

      it('refuses an unsafe URL the store hands back', async () => {
         vi.stubGlobal('fetch', fetchWithBlobSpy())
         uploadMock.mockResolvedValue({ url: 'https://evil.test/a.png' })

         const onChange = vi.fn()
         render(
            <ImageUpload value={[]} onChange={onChange} onRemove={vi.fn()} />
         )
         await waitForUploader()

         pickFile()

         expect(await screen.findByRole('alert')).toBeInTheDocument()
         expect(onChange).not.toHaveBeenCalled()
      })
   })

   it('the storefront widget uses the registered server URL as well', async () => {
      const onChange = vi.fn()
      const onRemove = vi.fn()
      vi.stubGlobal(
         'fetch',
         vi.fn((url: string) =>
            Promise.resolve(
               url.includes('/api/admin/uploads/sources')
                  ? Response.json({ blob: false, cloudinary: true })
                  : Response.json({
                       url: 'https://res.cloudinary.com/demo/image/upload/v1/store.png',
                    })
            )
         )
      )

      render(
         <ImageUpload
            value={['https://res.cloudinary.com/demo/image/upload/v1/a.png']}
            onChange={onChange}
            onRemove={onRemove}
         />
      )

      await waitForUploader()
      fireEvent.click(last(screen.getAllByRole('button')))
      expect(widgetState.opens).toBe(1)
      await act(async () => {
         await widgetState.onSuccess?.({
            info: { secure_url: 'https://cdn/store.svg' },
         })
      })
      expect(onChange).not.toHaveBeenCalled()
      await act(async () => {
         await widgetState.onSuccess?.({
            info: {
               public_id: 'avalunashop/store',
               version: 1,
               signature: 'a'.repeat(40),
            },
         })
      })
      expect(onChange).toHaveBeenCalledWith(
         'https://res.cloudinary.com/demo/image/upload/v1/store.png'
      )
   })
})
