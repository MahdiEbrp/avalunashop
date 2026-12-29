import EditGatewayPage from '@/app/admin/(dashboard)/gateways/[providerId]/page'
import { GatewayForm } from '@/app/admin/(dashboard)/gateways/components/gateway-form'
import NewGatewayPage from '@/app/admin/(dashboard)/gateways/new/page'
import EditTaxPage from '@/app/admin/(dashboard)/tax/[taxRateId]/page'
import { TaxForm } from '@/app/admin/(dashboard)/tax/components/tax-form'
import NewTaxPage from '@/app/admin/(dashboard)/tax/new/page'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'react-hot-toast'

import { signInAsAdmin } from '../support/admin-actor'
import { fetchBody, withFetch } from '../support/http'
import { routerMock } from '../support/navigation'

vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})

vi.mock('react-hot-toast', () => ({
   toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

afterEach(() => {
   vi.unstubAllGlobals()
   vi.clearAllMocks()
   routerMock.push.mockClear()
})

beforeEach(() => {
   signInAsAdmin()
})

const submit = () =>
   screen.getByRole('button', { name: /افزودن|ذخیره تغییرات|در حال ذخیره/ })

/* The forms are wizards now: fields live on steps, submit on the review. */
const advance = async (
   user: ReturnType<typeof userEvent.setup>,
   label: string
) => {
   await user.click(screen.getByRole('button', { name: `ادامه: ${label}` }))
}

describe('tax form', () => {
   it('creates a rate, converting a percentage to a fraction', async () => {
      const user = userEvent.setup()
      const fetchMock = withFetch([{ json: { id: 'r1' }, status: 201 }])

      render(<TaxForm />)

      await user.type(
         screen.getByLabelText('عنوان نرخ'),
         'مالیات بر ارزش افزوده'
      )
      await advance(user, 'قیمت و شرایط')
      await user.type(screen.getByLabelText('نرخ (درصد)'), '9')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      /* 9% is stored as 0.09 — the schema's own unit. */
      expect(fetchBody(fetchMock)).toEqual({
         title: 'مالیات بر ارزش افزوده',
         rate: 0.09,
         priority: 0,
         appliesToShipping: true,
         isActive: true,
      })
      expect(toast.success).toHaveBeenCalledWith('نرخ مالیات ذخیره شد.')
      expect(routerMock.push).toHaveBeenCalledWith('/admin/tax')
   })

   it('loads an existing rate as a percentage', async () => {
      const user = userEvent.setup()
      render(
         <TaxForm
            initialData={{
               id: 'r1',
               title: 'عوارض',
               rate: 0.0825,
               appliesToShipping: false,
               priority: 2,
            }}
         />
      )

      await advance(user, 'قیمت و شرایط')
      expect(screen.getByDisplayValue('8.25')).toBeInTheDocument()
      expect(screen.getByDisplayValue('2')).toBeInTheDocument()
      expect(screen.getByLabelText(/ارسال/)).not.toBeChecked()
   })

   it('PATCHes an existing rate without re-sending isActive', async () => {
      const user = userEvent.setup()
      const fetchMock = withFetch([{ json: { id: 'r1' } }])

      render(
         <TaxForm
            initialData={{
               id: 'r1',
               title: 'عوارض',
               rate: 0.05,
               appliesToShipping: true,
               priority: 0,
            }}
         />
      )

      await advance(user, 'قیمت و شرایط')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/admin/tax-rates/r1')
      expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('PATCH')
      expect(fetchBody(fetchMock)).not.toHaveProperty('isActive')
   })

   it('maps an invalid payload to its Persian sentence', async () => {
      const user = userEvent.setup()
      withFetch([{ json: { message: 'INVALID_TAX_RATE' }, status: 400 }])

      render(<TaxForm />)

      await user.type(screen.getByLabelText('عنوان نرخ'), 'عوارض')
      await advance(user, 'قیمت و شرایط')
      await user.type(screen.getByLabelText('نرخ (درصد)'), '5')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'اطلاعات نرخ مالیات معتبر نیست.'
         )
      })
   })

   it('falls back to the generic save failure', async () => {
      const user = userEvent.setup()
      withFetch([{ json: { message: 'SOMETHING_NEW' }, status: 500 }])

      render(<TaxForm />)

      await user.type(screen.getByLabelText('عنوان نرخ'), 'عوارض')
      await advance(user, 'قیمت و شرایط')
      await user.type(screen.getByLabelText('نرخ (درصد)'), '5')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'ذخیره نرخ مالیات ناموفق بود.'
         )
      })
   })

   it('treats a blank priority as zero', async () => {
      const user = userEvent.setup()
      const fetchMock = withFetch([{ json: { id: 'r1' }, status: 201 }])

      render(<TaxForm />)

      await user.type(screen.getByLabelText('عنوان نرخ'), 'عوارض')
      await advance(user, 'قیمت و شرایط')
      await user.type(screen.getByLabelText('نرخ (درصد)'), '3')
      await user.clear(screen.getByLabelText(/اولویت/))
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      expect(fetchBody(fetchMock)).toMatchObject({ priority: 0 })
   })

   it('falls back when the save body carries no code', async () => {
      const user = userEvent.setup()
      withFetch([{ json: {}, status: 500 }])

      render(<TaxForm />)

      await user.type(screen.getByLabelText('عنوان نرخ'), 'عوارض')
      await advance(user, 'قیمت و شرایط')
      await user.type(screen.getByLabelText('نرخ (درصد)'), '5')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'ذخیره نرخ مالیات ناموفق بود.'
         )
      })
   })

   it('falls back when the save rejection is not an Error', async () => {
      const user = userEvent.setup()
      withFetch([{ reject: 'boom' }])

      render(<TaxForm />)

      await user.type(screen.getByLabelText('عنوان نرخ'), 'عوارض')
      await advance(user, 'قیمت و شرایط')
      await user.type(screen.getByLabelText('نرخ (درصد)'), '5')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'ذخیره نرخ مالیات ناموفق بود.'
         )
      })
   })

   it('carries the edited priority and shipping toggle into the payload', async () => {
      const user = userEvent.setup()
      const fetchMock = withFetch([{ json: { id: 'r1' }, status: 201 }])

      render(<TaxForm />)

      await user.type(screen.getByLabelText('عنوان نرخ'), 'عوارض')
      await advance(user, 'قیمت و شرایط')
      await user.type(screen.getByLabelText('نرخ (درصد)'), '2.5')
      await user.clear(screen.getByLabelText(/اولویت/))
      await user.type(screen.getByLabelText(/اولویت/), '4')
      await user.click(screen.getByLabelText(/ارسال/))
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      expect(fetchBody(fetchMock)).toMatchObject({
         rate: 0.025,
         priority: 4,
         appliesToShipping: false,
      })
   })

   it('blocks advancing past an empty title', async () => {
      const user = userEvent.setup()
      render(<TaxForm />)

      await advance(user, 'قیمت و شرایط')

      /* Two alerts by design: the form's own error and the wizard's
         incomplete-step notice. Scope to the form's message. */
      expect(
         screen.getByText('اطلاعات نرخ مالیات معتبر نیست.')
      ).toHaveAttribute('role', 'alert')
      expect(screen.getByLabelText('عنوان نرخ')).toBeInTheDocument()
      expect(screen.queryByLabelText('نرخ (درصد)')).not.toBeInTheDocument()
   })

   it('sends the operator back to the list from cancel', () => {
      render(<TaxForm />)

      expect(screen.getByRole('link', { name: 'انصراف' })).toHaveAttribute(
         'href',
         '/admin/tax'
      )
   })
})

describe('gateway form', () => {
   it('creates a provider with a key and reports success', async () => {
      const user = userEvent.setup()
      const fetchMock = withFetch([{ json: { id: 'g1' }, status: 201 }])

      render(<GatewayForm />)

      await user.type(screen.getByLabelText('عنوان نمایشی'), 'زرین‌پال')
      await advance(user, 'اتصال')
      await user.type(screen.getByLabelText(/کلید مرچنت/), 'secret-key')
      await user.click(screen.getByRole('checkbox', { name: /فعال باشد/ }))
      await advance(user, 'بازبینی و ذخیره')
      /* The review step masks the key instead of echoing the secret. */
      expect(screen.queryByText(/secret-key/)).not.toBeInTheDocument()
      expect(screen.getByText('••••••••')).toBeInTheDocument()
      await user.click(submit())

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      expect(fetchBody(fetchMock)).toMatchObject({
         title: 'زرین‌پال',
         description: null,
         websiteUrl: null,
         sandbox: true,
         isActive: true,
         merchantKey: 'secret-key',
      })
      expect(toast.success).toHaveBeenCalledWith('درگاه پرداخت ذخیره شد.')
      expect(routerMock.push).toHaveBeenCalledWith('/admin/gateways')
   })

   it('omits the key when the field is left empty', async () => {
      const user = userEvent.setup()
      const fetchMock = withFetch([{ json: { id: 'g1' } }])

      render(
         <GatewayForm
            initialData={{
               id: 'g1',
               title: 'TabaPay',
               description: null,
               websiteUrl: null,
               isActive: true,
               sandbox: false,
               credentialsConfigured: true,
            }}
         />
      )

      await advance(user, 'اتصال')
      expect(
         screen.getByPlaceholderText('برای تغییر کلید، مقدار جدید را وارد کنید')
      ).toBeInTheDocument()
      await advance(user, 'بازبینی و ذخیره')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      /* An empty field means "keep the stored secret", not "erase it". */
      expect(fetchBody(fetchMock)).not.toHaveProperty('merchantKey')
   })

   it('prefills the stored provider fields', async () => {
      const user = userEvent.setup()
      render(
         <GatewayForm
            initialData={{
               id: 'g1',
               title: 'TabaPay',
               description: 'درگاه اصلی',
               websiteUrl: 'https://tabapay.ir',
               isActive: false,
               sandbox: true,
               credentialsConfigured: false,
            }}
         />
      )

      expect(screen.getByDisplayValue('TabaPay')).toBeInTheDocument()
      expect(screen.getByDisplayValue('درگاه اصلی')).toBeInTheDocument()
      expect(screen.getByDisplayValue('https://tabapay.ir')).toBeInTheDocument()
      await advance(user, 'اتصال')
      expect(
         screen.getByPlaceholderText('کلید مرچنت را وارد کنید')
      ).toBeInTheDocument()
      expect(screen.getByLabelText(/فعال باشد/)).not.toBeChecked()
   })

   it('surfaces the pending-transactions rejection', async () => {
      const user = userEvent.setup()
      withFetch([
         { json: { message: 'GATEWAY_HAS_PENDING_TRANSACTIONS' }, status: 409 },
      ])

      render(
         <GatewayForm
            initialData={{
               id: 'g1',
               title: 'TabaPay',
               description: null,
               websiteUrl: null,
               isActive: true,
               sandbox: true,
               credentialsConfigured: true,
            }}
         />
      )

      await advance(user, 'اتصال')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'تراکنش در حال پردازشی وجود دارد'
         )
      })
   })

   it('surfaces a duplicate title', async () => {
      const user = userEvent.setup()
      withFetch([
         { json: { message: 'PAYMENT_PROVIDER_TITLE_EXISTS' }, status: 409 },
      ])

      render(<GatewayForm />)

      await user.type(screen.getByLabelText('عنوان نمایشی'), 'زرین‌پال')
      await advance(user, 'اتصال')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'درگاهی با این عنوان قبلاً ثبت شده است.'
         )
      })
   })

   it('surfaces the credentials rejection', async () => {
      const user = userEvent.setup()
      withFetch([
         {
            json: {
               message:
                  'GATEWAY_CREDENTIALS_REQUIRED_OR_ENCRYPTION_KEY_INVALID',
            },
            status: 400,
         },
      ])

      render(<GatewayForm />)

      await user.type(screen.getByLabelText('عنوان نمایشی'), 'زرین‌پال')
      await advance(user, 'اتصال')
      await user.type(screen.getByLabelText(/کلید مرچنت/), 'k')
      await user.click(screen.getByRole('checkbox', { name: /فعال باشد/ }))
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'برای فعال‌سازی درگاه، کلید مرچنت معتبر لازم است'
         )
      })
   })

   it('falls back to the generic save failure', async () => {
      const user = userEvent.setup()
      withFetch([{ json: { message: 'SOMETHING_NEW' }, status: 500 }])

      render(<GatewayForm />)

      await user.type(screen.getByLabelText('عنوان نمایشی'), 'زرین‌پال')
      await advance(user, 'اتصال')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'ذخیره درگاه پرداخت ناموفق بود.'
         )
      })
   })

   it('falls back when the save body carries no code', async () => {
      const user = userEvent.setup()
      withFetch([{ json: {}, status: 500 }])

      render(<GatewayForm />)

      await user.type(screen.getByLabelText('عنوان نمایشی'), 'زرین‌پال')
      await advance(user, 'اتصال')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'ذخیره درگاه پرداخت ناموفق بود.'
         )
      })
   })

   it('falls back when the save rejection is not an Error', async () => {
      const user = userEvent.setup()
      withFetch([{ reject: 'boom' }])

      render(<GatewayForm />)

      await user.type(screen.getByLabelText('عنوان نمایشی'), 'زرین‌پال')
      await advance(user, 'اتصال')
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(screen.getByRole('alert')).toHaveTextContent(
            'ذخیره درگاه پرداخت ناموفق بود.'
         )
      })
   })

   it('carries every edited field into the payload', async () => {
      const user = userEvent.setup()
      const fetchMock = withFetch([{ json: { id: 'g1' }, status: 201 }])

      render(<GatewayForm />)

      await user.type(screen.getByLabelText('عنوان نمایشی'), 'زرین‌پال')
      await user.type(
         screen.getByLabelText('وب‌سایت درگاه (اختیاری)'),
         'https://zarinpal.com'
      )
      await user.type(screen.getByLabelText('توضیحات (اختیاری)'), 'درگاه اصلی')
      await advance(user, 'اتصال')
      await user.click(screen.getByRole('checkbox', { name: /حالت آزمایشی/ }))
      await advance(user, 'بازبینی و ذخیره')
      await user.click(submit())

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(1)
      })
      expect(fetchBody(fetchMock)).toMatchObject({
         title: 'زرین‌پال',
         websiteUrl: 'https://zarinpal.com',
         description: 'درگاه اصلی',
         sandbox: false,
         isActive: false,
      })
   })

   it('sends the operator back to the list from cancel', () => {
      render(<GatewayForm />)

      expect(screen.getByRole('link', { name: 'انصراف' })).toHaveAttribute(
         'href',
         '/admin/gateways'
      )
   })
})

describe('the tax and gateway route files', () => {
   it('renders the bare create forms', async () => {
      const { unmount } = render(await NewTaxPage())
      expect(screen.getByLabelText('عنوان نرخ')).toBeInTheDocument()
      unmount()

      render(await NewGatewayPage())
      expect(screen.getByLabelText('عنوان نمایشی')).toBeInTheDocument()
   })

   it('asks for the rate by id and 404s when it is gone', async () => {
      const { prismaMock } = await import('../support/db')
      const { notFound } = await import('../support/navigation')
      prismaMock.taxRate.findUnique.mockResolvedValue(null)

      await expect(
         EditTaxPage({ params: Promise.resolve({ taxRateId: 'missing' }) })
      ).rejects.toThrow()

      expect(prismaMock.taxRate.findUnique).toHaveBeenCalledWith(
         expect.objectContaining({ where: { id: 'missing' } })
      )
      expect(notFound).toHaveBeenCalled()
   })

   it('renders the tax edit form from the stored row', async () => {
      const { prismaMock } = await import('../support/db')
      prismaMock.taxRate.findUnique.mockResolvedValue({
         id: 'r1',
         title: 'عوارض',
         rate: 0.07,
         appliesToShipping: true,
         priority: 1,
      })

      render(
         await EditTaxPage({ params: Promise.resolve({ taxRateId: 'r1' }) })
      )

      expect(screen.getByDisplayValue('عوارض')).toBeInTheDocument()
      await advance(userEvent.setup(), 'قیمت و شرایط')
      expect(screen.getByDisplayValue('7')).toBeInTheDocument()
   })

   it('renders the gateway edit form from the stored row', async () => {
      const { prismaMock } = await import('../support/db')
      prismaMock.paymentProvider.findUnique.mockResolvedValue({
         id: 'g1',
         code: 'tabapay',
         title: 'TabaPay',
         description: null,
         websiteUrl: null,
         isActive: true,
         settings: { sandbox: false },
         credentialsEncrypted: null,
         credentialsUpdatedAt: null,
      })

      render(
         await EditGatewayPage({
            params: Promise.resolve({ providerId: 'g1' }),
         })
      )

      expect(screen.getByDisplayValue('TabaPay')).toBeInTheDocument()
      await advance(userEvent.setup(), 'اتصال')
      /* A stored-but-unreadable blob still counts as "not configured". */
      expect(
         screen.getByPlaceholderText('کلید مرچنت را وارد کنید')
      ).toBeInTheDocument()
   })

   it('404s a missing gateway row', async () => {
      const { prismaMock } = await import('../support/db')
      prismaMock.paymentProvider.findUnique.mockResolvedValue(null)

      await expect(
         EditGatewayPage({ params: Promise.resolve({ providerId: 'gone' }) })
      ).rejects.toThrow()
   })

   it('maps a stored provider row into the form shape', async () => {
      const { serializeProvider } =
         await import('@/lib/admin/payment-providers')

      /* `credentialsEncrypted` never reaches the client: the page only learns
         whether a readable key exists. */
      expect(
         serializeProvider({
            id: 'g1',
            code: 'tabapay',
            title: 'TabaPay',
            description: null,
            websiteUrl: null,
            isActive: true,
            settings: { sandbox: false },
            credentialsEncrypted: null,
            credentialsUpdatedAt: null,
         })
      ).toMatchObject({
         id: 'g1',
         title: 'TabaPay',
         isActive: true,
         sandbox: false,
         credentialsConfigured: false,
         ordersCount: 0,
      })
   })
})
