import { ShippingForm } from '@/app/admin/(dashboard)/shipping/components/shipping-form'
import ShippingPage from '@/app/admin/(dashboard)/shipping/page'
import {
   fireEvent,
   render,
   screen,
   waitFor,
   within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'react-hot-toast'

import { present } from '../support/assert'
import { jsonBody, rejectWith } from '../support/http'
import { routerMock } from '../support/navigation'

vi.mock('react-hot-toast', () => ({ toast: { success: vi.fn() } }))

/* The form is a wizard now: fields live on steps, submit on the review. */
async function nextStep(label: string) {
   const user = userEvent.setup()
   await user.click(screen.getByRole('button', { name: `ادامه: ${label}` }))
}

async function fillBasic(code = 'post', title = 'پست') {
   fireEvent.change(screen.getByLabelText('کد یکتا (انگلیسی)'), {
      target: { value: code },
   })
   fireEvent.change(screen.getByLabelText('عنوان نمایشی'), {
      target: { value: title },
   })
   await nextStep('قیمت و شرایط')
}

/* Radix Select: open the combobox, then pick the option by its label. */
async function chooseOption(comboboxName: string, optionName: string) {
   const user = userEvent.setup()
   await user.click(screen.getByRole('combobox', { name: comboboxName }))
   await user.click(await screen.findByRole('option', { name: optionName }))
}

let currentSearchParams = new URLSearchParams()
vi.mock('next/navigation', async () => {
   const navigation = await import('../support/navigation')
   return {
      ...navigation,
      useRouter: () => routerMock,
      useSearchParams: () => currentSearchParams,
   }
})
beforeEach(() => {
   currentSearchParams = new URLSearchParams()
   routerMock.push.mockClear()
   routerMock.refresh.mockClear()
   vi.mocked(toast.success).mockClear()
})

const flat = {
   id: 'sm1',
   code: 'post-pishtaz',
   title: 'پست پیشتاز',
   description: null,
   type: 'FlatRate' as const,
   amount: 45_000,
   freeAbove: null,
   isActive: true,
   sortOrder: 0,
   allowedCities: ['تهران', 'کرج'],
   _count: { orders: 3 },
}

const free = {
   ...flat,
   id: 'sm2',
   code: 'free-shipping',
   title: 'ارسال رایگان',
   type: 'Free' as const,
   amount: 0,
   allowedCities: [],
}

const freeAbove = {
   ...flat,
   id: 'sm3',
   code: 'free-above',
   title: 'بالای ۵۰۰ هزار',
   type: 'FreeAbove' as const,
   freeAbove: 500_000,
   isActive: false,
}

const carrier = {
   ...flat,
   id: 'sm4',
   code: 'tipax-live',
   title: 'تیپاکس',
   type: 'CarrierCalculated' as const,
}

function jsonResponse(body: unknown, ok = true) {
   return Promise.resolve({ ok, json: () => Promise.resolve(body) })
}

function stubFetch(...responses: Promise<unknown>[]) {
   for (const r of responses)
      r.catch(() => {
         /* noop */
      })
   const queue = [...responses]
   const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.includes('/default'))
         return jsonResponse({ enabled: true, inEffect: false })
      const next = queue.shift()
      if (next === undefined) throw new Error('unexpected fetch call')
      return await next
   })
   vi.stubGlobal('fetch', fetchMock)
   return fetchMock
}

function payloadOf(fetchMock: ReturnType<typeof stubFetch>, index = 1) {
   return jsonBody(fetchMock.mock.calls[index][1]?.body)
}

afterEach(() => {
   vi.unstubAllGlobals()
})

describe('admin shipping page', () => {
   it('shows a loading state first', () => {
      stubFetch(new Promise(() => new Response('{}')))

      render(<ShippingPage />)

      expect(screen.getByText('در حال بارگذاری...')).toBeInTheDocument()
   })

   it('lists methods with their price, city list and order count', async () => {
      stubFetch(jsonResponse([flat, free, freeAbove, carrier]))

      render(<ShippingPage />)

      expect(await screen.findByText('پست پیشتاز')).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'افزودن روش ارسال' })
      ).toHaveAttribute('href', '/admin/shipping/new')
      expect(
         screen.queryByLabelText('کد یکتا (انگلیسی)')
      ).not.toBeInTheDocument()
      expect(
         screen.getAllByRole('link', { name: 'ویرایش' })[0]
      ).toHaveAttribute('href', '/admin/shipping/sm1')
      expect(screen.getAllByText('۴۵٬۰۰۰ تومان').length).toBeGreaterThan(0)
      expect(screen.getAllByText('رایگان').length).toBeGreaterThan(0)
      expect(screen.getByText(/رایگان از ۵۰۰٬۰۰۰ تومان/)).toBeInTheDocument()
      expect(screen.getAllByText(/تهران، کرج/).length).toBeGreaterThan(0)
      expect(screen.getAllByText(/همه شهرها/).length).toBeGreaterThan(0)
      expect(
         screen.getAllByText(/محاسبه توسط شرکت حمل‌ونقل/).length
      ).toBeGreaterThan(0)
      expect(screen.getByText('روش‌های ثبت‌شده (4)')).toBeInTheDocument()
   })

   it('shows zero related orders when the API omits the count', async () => {
      stubFetch(jsonResponse([{ ...flat, _count: undefined }]))
      render(<ShippingPage />)
      expect(await screen.findByText('پست پیشتاز')).toBeInTheDocument()
      expect(screen.getAllByText(/0 سفارش مرتبط/).length).toBeGreaterThan(0)
   })

   it('shows the empty state when nothing is stored', async () => {
      stubFetch(jsonResponse([]))

      render(<ShippingPage />)

      expect(
         await screen.findByText('هنوز روش ارسالی ثبت نشده است.')
      ).toBeInTheDocument()
   })

   it('translates a read failure and offers no form data', async () => {
      stubFetch(
         jsonResponse({ message: 'SHIPPING_METHODS_READ_FAILED' }, false)
      )

      render(<ShippingPage />)

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'دریافت روش‌های ارسال انجام نشد.'
      )
   })

   it('falls back to a Persian message for an unknown read failure', async () => {
      stubFetch(Promise.reject(new Error('boom')))

      render(<ShippingPage />)

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'دریافت روش‌های ارسال انجام نشد.'
      )
   })

   it('creates a method with cities picked from the coverage picker', async () => {
      const fetchMock = stubFetch(jsonResponse({ id: 'new' }, true))

      render(<ShippingForm />)

      fireEvent.change(screen.getByLabelText('کد یکتا (انگلیسی)'), {
         target: { value: ' Post ' },
      })
      fireEvent.change(screen.getByLabelText('عنوان نمایشی'), {
         target: { value: 'پست' },
      })
      await nextStep('قیمت و شرایط')
      fireEvent.change(screen.getByLabelText('هزینه ارسال (تومان)'), {
         target: { value: '45000' },
      })
      await nextStep('پوشش و هزینه')
      fireEvent.change(screen.getByLabelText('جستجوی استان یا شهر'), {
         target: { value: 'تهران' },
      })
      fireEvent.click(screen.getByLabelText('تهران'))
      fireEvent.change(screen.getByLabelText('جستجوی استان یا شهر'), {
         target: { value: 'کرج' },
      })
      fireEvent.click(screen.getByLabelText('کرج'))
      await nextStep('بازبینی و ذخیره')
      expect(screen.getByText('پست')).toBeInTheDocument()
      fireEvent.submit(screen.getByRole('button', { name: 'افزودن روش ارسال' }))

      await waitFor(() => {
         expect(toast.success).toHaveBeenCalledWith('روش ارسال ذخیره شد.')
      })
      expect(routerMock.push).toHaveBeenCalledWith('/admin/shipping')
      expect(routerMock.refresh).toHaveBeenCalled()

      expect(payloadOf(fetchMock, 0)).toMatchObject({
         code: 'post',
         title: 'پست',
         type: 'FlatRate',
         amount: 45_000,
         freeAbove: null,
         isActive: true,
         allowedCities: [],
         allowedProvinceIds: [],
         allowedCityIds: ['amar-c-2301021576', 'amar-c-3001011590'],
      })
      expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/shipping-methods')
      expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
   })

   it('reveals the threshold field only for the free-above type', async () => {
      render(<ShippingForm />)
      await fillBasic()

      expect(
         screen.queryByLabelText(/حداقل مبلغ سفارش/)
      ).not.toBeInTheDocument()

      await chooseOption('نوع روش ارسال', 'رایگان بالاتر از مبلغ مشخص')

      fireEvent.change(screen.getByLabelText(/حداقل مبلغ سفارش/), {
         target: { value: '500000' },
      })
      expect(screen.getByLabelText('هزینه ارسال (تومان)')).not.toBeDisabled()
   })

   it('disables the amount field for a free method', async () => {
      render(<ShippingForm />)
      await fillBasic()

      await chooseOption('نوع روش ارسال', 'ارسال رایگان')

      expect(screen.getByLabelText('هزینه ارسال (تومان)')).toBeDisabled()
   })

   it('sends a PATCH when editing an existing method', async () => {
      const fetchMock = stubFetch(jsonResponse({ id: 'sm1' }))

      render(<ShippingForm initialData={flat} />)

      expect(screen.getByText('ویرایش روش ارسال')).toBeInTheDocument()
      expect(screen.getByLabelText('عنوان نمایشی')).toHaveValue('پست پیشتاز')

      fireEvent.change(screen.getByLabelText('عنوان نمایشی'), {
         target: { value: 'پست نو' },
      })
      await nextStep('قیمت و شرایط')
      await nextStep('پوشش و هزینه')
      await nextStep('بازبینی و ذخیره')
      fireEvent.submit(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock.mock.calls[0][0]).toBe(
            '/api/admin/shipping-methods/sm1'
         )
      })
      expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH')
      expect(payloadOf(fetchMock, 0).isActive).toBeUndefined()
   })

   it('offers a link back to the list when editing', () => {
      render(<ShippingForm initialData={flat} />)
      expect(screen.getByRole('link', { name: 'انصراف' })).toHaveAttribute(
         'href',
         '/admin/shipping'
      )
      expect(screen.getByLabelText('عنوان نمایشی')).toHaveValue('پست پیشتاز')
   })

   it('shows the API code translated when saving is rejected', async () => {
      stubFetch(jsonResponse({ message: 'SHIPPING_METHOD_CODE_EXISTS' }, false))

      render(<ShippingForm />)
      await fillBasic()
      await nextStep('پوشش و هزینه')
      await nextStep('بازبینی و ذخیره')

      fireEvent.submit(screen.getByRole('button', { name: 'افزودن روش ارسال' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'این کد قبلاً برای روش دیگری ثبت شده است.'
      )
   })

   it('falls back to a Persian message when saving fails unexpectedly', async () => {
      stubFetch(Promise.reject(new Error('boom')))

      render(<ShippingForm />)
      await fillBasic()
      await nextStep('پوشش و هزینه')
      await nextStep('بازبینی و ذخیره')

      fireEvent.submit(screen.getByRole('button', { name: 'افزودن روش ارسال' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'ذخیره روش ارسال ناموفق بود.'
      )
   })

   it('toggles a method off', async () => {
      const fetchMock = stubFetch(
         jsonResponse([flat]),
         jsonResponse({ id: 'sm1' }),
         jsonResponse([{ ...flat, isActive: false }])
      )

      render(<ShippingPage />)

      fireEvent.click(
         await screen.findByRole('button', { name: 'غیرفعال‌کردن' })
      )

      await waitFor(() => {
         expect(
            fetchMock.mock.calls.find(
               ([, init]) => init?.method === 'PATCH'
            )?.[1]?.body
         ).toBe('{"isActive":false}')
      })
      expect(await screen.findByText('غیرفعال')).toBeInTheDocument()
   })

   it('reports a failed toggle', async () => {
      stubFetch(jsonResponse([flat]), jsonResponse({}, false))

      render(<ShippingPage />)

      fireEvent.click(
         await screen.findByRole('button', { name: 'غیرفعال‌کردن' })
      )

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'تغییر وضعیت روش ارسال انجام نشد.'
      )
   })

   it('asks in a dialog, then sends DELETE when confirmed', async () => {
      const fetchMock = stubFetch(
         jsonResponse([flat]),
         jsonResponse({ deleted: true }),
         jsonResponse([])
      )

      render(<ShippingPage />)

      fireEvent.click(await screen.findByRole('button', { name: 'حذف / توقف' }))

      /* The confirm is an in-app dialog now: it carries the method's name and
         a verb that says what will happen, neither of which `confirm()` can. */
      const dialog = await screen.findByRole('dialog')
      expect(dialog).toHaveTextContent(flat.title)
      expect(
         within(dialog).getByRole('button', { name: 'حذف / توقف' })
      ).toBeInTheDocument()

      fireEvent.click(
         within(dialog).getByRole('button', { name: 'حذف / توقف' })
      )

      await waitFor(() => {
         expect(
            fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')
         ).toBe(true)
      })
      expect(await screen.findByText('روش ارسال غیرفعال شد.')).toHaveAttribute(
         'role',
         'status'
      )
   })

   it('sends nothing when the operator cancels the dialog', async () => {
      const fetchMock = stubFetch(jsonResponse([flat]))

      render(<ShippingPage />)

      fireEvent.click(await screen.findByRole('button', { name: 'حذف / توقف' }))

      const dialog = await screen.findByRole('dialog')
      fireEvent.click(within(dialog).getByRole('button', { name: 'انصراف' }))

      await waitFor(() => {
         expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
      expect(
         fetchMock.mock.calls.filter(([url]) => !url.includes('/default'))
      ).toHaveLength(1)
   })

   it('reports a failed disable', async () => {
      stubFetch(jsonResponse([flat]), jsonResponse({}, false))

      render(<ShippingPage />)

      fireEvent.click(await screen.findByRole('button', { name: 'حذف / توقف' }))
      const dialog = await screen.findByRole('dialog')
      fireEvent.click(
         within(dialog).getByRole('button', { name: 'حذف / توقف' })
      )

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'غیرفعال‌سازی روش ارسال انجام نشد.'
      )
   })

   it('does not let a carrier-calculated method be edited', async () => {
      stubFetch(jsonResponse([carrier]))

      render(<ShippingPage />)

      expect(
         await screen.findByRole('button', { name: 'ویرایش' })
      ).toBeDisabled()
   })

   it('shows an inactive method as re-enablable', async () => {
      stubFetch(jsonResponse([freeAbove]))

      render(<ShippingPage />)

      const priceLabel = await screen.findByText('بالای ۵۰۰ هزار')
      const article = present(priceLabel.closest('article'))
      expect(article).not.toBeNull()
      expect(
         within(article).getByRole('button', { name: 'فعال‌کردن' })
      ).toBeInTheDocument()
      expect(
         within(article).getByRole('button', { name: 'حذف / توقف' })
      ).toBeDisabled()
   })
})

describe('admin shipping page — remaining branches', () => {
   it('falls back when a read failure carries no code', async () => {
      stubFetch(jsonResponse({}, false))

      render(<ShippingPage />)

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'دریافت روش‌های ارسال انجام نشد.'
      )
   })

   it('survives a non-Error rejection while reading', async () => {
      stubFetch(rejectWith('boom'))

      render(<ShippingPage />)

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'دریافت روش‌های ارسال انجام نشد.'
      )
   })

   it('defaults empty amount and sort order to zero and keeps the threshold', async () => {
      const fetchMock = stubFetch(jsonResponse({ id: 'new' }))

      render(<ShippingForm />)

      fireEvent.change(screen.getByLabelText('کد یکتا (انگلیسی)'), {
         target: { value: 'free-above' },
      })
      fireEvent.change(screen.getByLabelText('عنوان نمایشی'), {
         target: { value: 'آستانه' },
      })
      await nextStep('قیمت و شرایط')
      await chooseOption('نوع روش ارسال', 'رایگان بالاتر از مبلغ مشخص')
      fireEvent.change(screen.getByLabelText(/حداقل مبلغ سفارش/), {
         target: { value: '500000' },
      })
      fireEvent.change(screen.getByLabelText(/هزینه ارسال \(تومان\)/), {
         target: { value: '' },
      })
      fireEvent.change(screen.getByLabelText(/اولویت نمایش/), {
         target: { value: '' },
      })
      await nextStep('پوشش و هزینه')
      await nextStep('بازبینی و ذخیره')
      fireEvent.submit(screen.getByRole('button', { name: 'افزودن روش ارسال' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })

      expect(payloadOf(fetchMock, 0)).toMatchObject({
         type: 'FreeAbove',
         freeAbove: 500_000,
         amount: 0,
         sortOrder: 0,
      })
   })

   it('falls back when a save failure carries no code', async () => {
      stubFetch(jsonResponse({}, false))

      render(<ShippingForm />)
      await fillBasic()
      await nextStep('پوشش و هزینه')
      await nextStep('بازبینی و ذخیره')

      fireEvent.submit(screen.getByRole('button', { name: 'افزودن روش ارسال' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'ذخیره روش ارسال ناموفق بود.'
      )
   })

   it('survives a non-Error rejection while saving', async () => {
      stubFetch(rejectWith('boom'))

      render(<ShippingForm />)
      await fillBasic()
      await nextStep('پوشش و هزینه')
      await nextStep('بازبینی و ذخیره')

      fireEvent.submit(screen.getByRole('button', { name: 'افزودن روش ارسال' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'ذخیره روش ارسال ناموفق بود.'
      )
   })

   it('loads a method without description, with a threshold and no order count into the form', async () => {
      render(
         <ShippingForm
            initialData={{
               ...freeAbove,
               description: null,
               freeAbove: 250_000,
               allowedCities: [],
            }}
         />
      )

      expect(screen.getByLabelText('توضیحات (اختیاری)')).toHaveValue('')

      /* Editing updates every draft field, including the plain text ones. */
      fireEvent.change(screen.getByLabelText('توضیحات (اختیاری)'), {
         target: { value: 'توضیح' },
      })
      expect(screen.getByLabelText('توضیحات (اختیاری)')).toHaveValue('توضیح')

      await nextStep('قیمت و شرایط')
      expect(screen.getByLabelText(/حداقل مبلغ سفارش/)).toHaveValue(250_000)
      fireEvent.change(screen.getByLabelText(/اولویت نمایش/), {
         target: { value: '7' },
      })
      expect(screen.getByLabelText(/اولویت نمایش/)).toHaveValue(7)
   })

   it('keeps carrier-priced methods out of the edit form', async () => {
      stubFetch(
         jsonResponse([
            carrier,
            { ...freeAbove, id: 'sm-null-threshold', freeAbove: null },
         ])
      )

      render(<ShippingPage />)

      expect(
         await screen.findByRole('button', { name: 'ویرایش' })
      ).toBeDisabled()
      expect(screen.getByRole('link', { name: 'ویرایش' })).toHaveAttribute(
         'href',
         '/admin/shipping/sm-null-threshold'
      )
      expect(screen.getByText(/رایگان از ۰ تومان/)).toBeInTheDocument()
      expect(
         screen.queryByLabelText('کد یکتا (انگلیسی)')
      ).not.toBeInTheDocument()
   })
})

describe('shipping filters and pagination', () => {
   it('starts collapsed, submits a search and resets the page', async () => {
      currentSearchParams = new URLSearchParams('page=2')
      stubFetch(jsonResponse([flat]))
      render(<ShippingPage />)
      await waitFor(() => {
         expect(screen.getByText('روش‌های ثبت‌شده (1)')).toBeInTheDocument()
      })
      const trigger = screen.getByRole('button', {
         name: 'فیلتر روش‌های ارسال',
      })
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(trigger)
      fireEvent.click(screen.getByRole('button', { name: 'اعمال فیلتر' }))
      expect(routerMock.push).toHaveBeenCalledWith('/admin/shipping')
      fireEvent.change(screen.getByLabelText('جستجوی عنوان یا کد'), {
         target: { value: ' Post ' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'اعمال فیلتر' }))
      expect(routerMock.push).toHaveBeenCalledWith('/admin/shipping?q=Post')
   })

   it('auto-opens active filters and filters by search, status and type', async () => {
      currentSearchParams = new URLSearchParams(
         'q=POST&status=active&type=FlatRate'
      )
      stubFetch(jsonResponse([flat, free, freeAbove]))
      render(<ShippingPage />)
      expect(await screen.findByText('پست پیشتاز')).toBeInTheDocument()
      expect(
         screen.queryByText('ارسال رایگان', { selector: 'h3' })
      ).not.toBeInTheDocument()
      expect(
         screen.getByRole('button', { name: 'فیلتر روش‌های ارسال' })
      ).toHaveAttribute('aria-expanded', 'true')
      await chooseOption('وضعیت', 'غیرفعال')
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/shipping?q=POST&status=inactive&type=FlatRate'
      )
      await chooseOption('نوع ارسال', 'ارسال رایگان')
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/shipping?q=POST&status=active&type=Free'
      )
      fireEvent.click(screen.getByRole('button', { name: 'پاک‌کردن فیلترها' }))
      expect(routerMock.push).toHaveBeenCalledWith('/admin/shipping')
   })

   it('shows the filtered empty state and ignores invalid filters and page numbers', async () => {
      currentSearchParams = new URLSearchParams(
         'q=missing&status=invalid&type=invalid&page=-2'
      )
      stubFetch(jsonResponse([flat]))
      render(<ShippingPage />)
      expect(
         await screen.findByText('روش ارسالی با این فیلترها پیدا نشد.')
      ).toBeInTheDocument()
      expect(screen.getByText('صفحه ۱ از ۱')).toBeInTheDocument()
   })

   it('paginates and preserves filters when navigating', async () => {
      currentSearchParams = new URLSearchParams('status=active')
      stubFetch(
         jsonResponse(
            Array.from({ length: 13 }, (_, i) => ({
               ...flat,
               id: String(i),
               title: `روش ${i}`,
            }))
         )
      )
      const { unmount } = render(<ShippingPage />)
      expect(await screen.findByText('روش 0')).toBeInTheDocument()
      expect(screen.queryByText('روش 12')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/shipping?status=active&page=2'
      )
      unmount()
      currentSearchParams = new URLSearchParams('status=active&page=2')
      stubFetch(
         jsonResponse(
            Array.from({ length: 13 }, (_, i) => ({
               ...flat,
               id: String(i),
               title: `روش ${i}`,
            }))
         )
      )
      render(<ShippingPage />)
      expect(await screen.findByText('روش 12')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'قبلی' }))
      expect(routerMock.push).toHaveBeenCalledWith(
         '/admin/shipping?status=active&page=1'
      )
   })
})

describe('disable dialog dismissal', () => {
   it('clears the pending method when the dialog is dismissed with Escape', async () => {
      stubFetch(jsonResponse([flat]))

      render(<ShippingPage />)

      fireEvent.click(await screen.findByRole('button', { name: 'حذف / توقف' }))
      const dialog = await screen.findByRole('dialog')

      fireEvent.keyDown(dialog, { key: 'Escape' })

      await waitFor(() => {
         expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })

      /* Reopening starts clean: the next confirm targets the method the user
         picked now, not the one from the dismissed dialog. */
      fireEvent.click(screen.getByRole('button', { name: 'حذف / توقف' }))
      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'انصراف' }))
   })
})

it('blocks advancing past an empty basic step', async () => {
   render(<ShippingForm />)

   await nextStep('قیمت و شرایط')

   /* Two alerts by design: the form's own error and the wizard's
      incomplete-step notice. Scope to the form's message. */
   expect(screen.getByText('اطلاعات روش ارسال معتبر نیست.')).toHaveAttribute(
      'role',
      'alert'
   )
   expect(screen.getByLabelText('کد یکتا (انگلیسی)')).toBeInTheDocument()
   expect(
      screen.queryByLabelText('هزینه ارسال (تومان)')
   ).not.toBeInTheDocument()
})

it('edits province and city coverage using canonical IDs', async () => {
   render(<ShippingForm />)
   await fillBasic()
   await nextStep('پوشش و هزینه')
   fireEvent.change(screen.getByLabelText('جستجوی استان یا شهر'), {
      target: { value: 'تهران' },
   })
   fireEvent.click(screen.getByLabelText(/تهران.*شهر/))
   fireEvent.click(screen.getByLabelText('تهران'))
   expect(screen.getByLabelText(/تهران.*شهر/)).toBeChecked()
   expect(screen.getByLabelText('تهران')).toBeChecked()
   expect(screen.getByText('تهران — تهران')).toBeInTheDocument()
})
