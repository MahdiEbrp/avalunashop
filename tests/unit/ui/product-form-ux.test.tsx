import { ProductVideoField } from '@/app/admin/(dashboard)/products/[productId]/components/steps/product-video-field'
import { StepBasic } from '@/app/admin/(dashboard)/products/[productId]/components/steps/step-basic'
import { StepMedia } from '@/app/admin/(dashboard)/products/[productId]/components/steps/step-media'
import { StepPricing } from '@/app/admin/(dashboard)/products/[productId]/components/steps/step-pricing'
import { StepSpecs } from '@/app/admin/(dashboard)/products/[productId]/components/steps/step-specs'
import {
   type ProductFormValues,
   formSchema,
} from '@/app/admin/(dashboard)/products/[productId]/components/wizard-schema'
import { ProductsTable } from '@/app/admin/(dashboard)/products/components/table'
import { WizardStepper } from '@/components/admin/shared/wizard-stepper'
import { Form } from '@/components/admin/ui/form'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { type UseFormReturn, useForm } from 'react-hook-form'

vi.mock('react-hot-toast', () => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}))
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')
   return { ...actual, ...navigation }
})

const user = () => userEvent.setup({ pointerEventsCheck: 0 })
const brands = [{ id: 'br1', title: 'Acme' }] as never[]

const validValues: ProductFormValues = {
   title: 'کفش رانینگ',
   description: '',
   keywords: '',
   images: [],
   videoUrl: null,
   weightGrams: null,
   packagedWeightGrams: null,
   preparationDays: null,
   price: 250_000,
   discount: 0,
   stock: 25,
   categoryIds: ['c1'],
   brandId: 'br1',
   isFeatured: false,
   isFastDelivery: false,
   isPhysical: true,
   attributes: [],
   options: [],
   variants: [],
}

function Harness({
   defaults,
   children,
}: Readonly<{
   defaults?: Partial<ProductFormValues>
   children: (form: UseFormReturn<ProductFormValues>) => React.ReactNode
}>) {
   const form = useForm<ProductFormValues>({
      defaultValues: { ...validValues, ...defaults },
   })
   return <Form {...form}>{children(form)}</Form>
}

const Probe = ({
   form,
   name,
}: Readonly<{
   form: UseFormReturn<ProductFormValues>
   name: keyof ProductFormValues
}>) => (
   <output data-testid={`probe-${name}`}>
      {JSON.stringify(form.watch(name))}
   </output>
)

afterEach(() => {
   vi.unstubAllGlobals()
})

const messagesFor = (patch: Partial<ProductFormValues>) => {
   const result = formSchema.safeParse({ ...validValues, ...patch })
   if (result.success) return []
   return result.error.issues.map((issue) => issue.message)
}

describe('wizard schema messages', () => {

   it('names the missing brand in Persian, never raw zod English', () => {
      expect(messagesFor({ brandId: '' })).toContain(
         'برند محصول را انتخاب کنید.'
      )
   })

   it('translates every other field the wizard can reject', () => {
      const cases: [Partial<ProductFormValues>, string][] = [
         [{ title: '  ' }, 'نام محصول را وارد کنید.'],
         [
            { title: 'ا'.repeat(121) },
            'نام محصول نمی‌تواند بیشتر از ۱۲۰ نویسه باشد.',
         ],
         [
            { price: 0 },
            'قیمت را به تومان وارد کنید؛ باید عددی صحیح و بیشتر از صفر باشد.',
         ],
         [{ discount: -1 }, 'تخفیف باید عددی صحیح و صفر یا بیشتر باشد.'],
         [{ price: 100, discount: 200 }, 'تخفیف نمی‌تواند از قیمت بیشتر باشد.'],
         [{ stock: -1 }, 'موجودی باید عددی صحیح و صفر یا بیشتر باشد.'],
         [{ categoryIds: [] }, 'دست‌کم یک دسته‌بندی انتخاب کنید.'],
         [{ weightGrams: 0 }, 'وزن باید عددی صحیح و بیشتر از صفر گرم باشد.'],
         [
            { preparationDays: 400 },
            'زمان آماده‌سازی نمی‌تواند بیشتر از ۳۶۵ روز باشد.',
         ],
         [
            { videoUrl: 'https://untrusted.example/video.mp4' },
            'ویدئوی انتخاب‌شده معتبر نیست؛ فایل MP4 یا WebM دیگری انتخاب کنید.',
         ],
         [
            { images: Array.from({ length: 21 }, () => 'https://cdn/a.png') },
            'حداکثر ۲۰ تصویر می‌توانید اضافه کنید.',
         ],
      ]
      for (const [patch, message] of cases) {
         expect(messagesFor(patch)).toContain(message)
      }
   })

   it('leaves no English zod default or internal code in any message', () => {
      const all = [
         ...messagesFor({ brandId: '', title: '', price: 0, categoryIds: [] }),
         ...messagesFor({ discount: 999_999 }),
         ...messagesFor({ videoUrl: 'not-a-video' }),
      ]
      expect(all.length).toBeGreaterThan(0)
      for (const message of all) {
         expect(message).not.toMatch(
            /Too small|Too big|Invalid input|expected|UNSAFE_|discountExceedsPrice/
         )
      }
   })
})

describe('StepBasic brand and counters', () => {
   it('marks required fields and counts characters in Persian digits', () => {
      const { container } = render(
         <Harness defaults={{ title: 'کفش', brandId: '' }}>
            {(form) => (
               <StepBasic form={form} brands={brands} disabled={false} />
            )}
         </Harness>
      )

      expect(container.textContent).toContain('نام محصول *')
      expect(container.textContent).toContain('برند *')
      expect(screen.getByRole('combobox')).toHaveAttribute(
         'aria-required',
         'true'
      )
      /* The name hint no longer tells the admin to put the brand in the
         name while a separate brand field sits beside it. */
      expect(container.textContent).toContain(
         'برند را در فیلد «برند» انتخاب کنید و نیازی به تکرار آن در نام نیست'
      )
      expect(container.textContent).toContain('۳ از ۱۲۰')
      expect(container.textContent).toContain('۰ از ۵٬۰۰۰')
      expect(container.textContent).not.toMatch(/\d/)
   })

   it('shows an inline-created brand as selected and clears its error', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            Promise.resolve(Response.json({ id: 'br2', title: 'Nova' }))
         )
      )
      const BrandWithError = ({
         form,
      }: Readonly<{ form: UseFormReturn<ProductFormValues> }>) => {
         useEffect(() => {
            form.setError('brandId', {
               message: 'برند محصول را انتخاب کنید.',
            })
            // eslint-disable-next-line react-hooks/exhaustive-deps -- seed the error once, as a failed «بعدی» press would
         }, [])
         return (
            <>
               <StepBasic form={form} brands={brands} disabled={false} />
               <Probe form={form} name="brandId" />
            </>
         )
      }
      render(
         <Harness defaults={{ brandId: '' }}>
            {(form) => <BrandWithError form={form} />}
         </Harness>
      )
      expect(
         await screen.findByText('برند محصول را انتخاب کنید.')
      ).toBeInTheDocument()

      await user().click(screen.getByRole('button', { name: /برند جدید/ }))
      await user().type(await screen.findByLabelText('نام برند'), 'Nova')
      await user().click(
         screen.getByRole('button', { name: 'ساخت و انتخاب برند' })
      )

      /* The combobox itself shows the new brand — before the route refresh
         could bring it back as a prop — and the error is gone. */
      await waitFor(() => {
         expect(screen.getByRole('combobox')).toHaveTextContent('Nova')
      })
      expect(
         screen.queryByText('برند محصول را انتخاب کنید.')
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('probe-brandId')).toHaveTextContent('"br2"')
   })
})

describe('StepSpecs empty states', () => {
   it('explains the empty list, offers inline creation, renders no stray paren', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() => Promise.resolve(Response.json([])))
      )
      const { container } = render(
         <Harness>
            {(form) => <StepSpecs form={form} disabled={false} />}
         </Harness>
      )

      expect(
         await screen.findByText(/مشخصی تعریف نشده است/)
      ).toBeInTheDocument()
      expect(container.textContent).toContain('اختیاری‌اند')
      expect(container.textContent).not.toContain(' ) ')

      await user().click(
         screen.getByRole('button', { name: /ساخت اولین مشخصه/ })
      )
      expect(await screen.findByLabelText('نام مشخصه')).toBeInTheDocument()
   })

   it('guides back to category selection when none is chosen', async () => {
      const onSelectCategory = vi.fn()
      render(
         <Harness defaults={{ categoryIds: [] }}>
            {(form) => (
               <StepSpecs
                  form={form}
                  disabled={false}
                  onSelectCategory={onSelectCategory}
               />
            )}
         </Harness>
      )

      expect(screen.getByText(/دسته‌بندی و نمایش/)).toBeInTheDocument()
      await user().click(
         screen.getByRole('button', { name: 'انتخاب دسته‌بندی' })
      )
      expect(onSelectCategory).toHaveBeenCalledTimes(1)
   })
})

describe('media step', () => {
   it('uses a Persian video button and leaks no infrastructure copy', () => {
      const { container } = render(
         <Harness>
            {(form) => <ProductVideoField form={form} disabled={false} />}
         </Harness>
      )

      expect(
         screen.getByRole('button', { name: 'افزودن ویدئو' })
      ).toBeInTheDocument()
      /* The native file box stays hidden behind that button. */
      expect(screen.getByLabelText('افزودن ویدئو')).toHaveClass('hidden')
      expect(container.textContent).not.toContain('Vercel')
      expect(container.textContent).not.toContain('Choose File')
      expect(container.textContent).toContain('حداکثر ۵۰ مگابایت')
   })

   it('states image formats and the size limit', () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            Promise.resolve(Response.json({ blob: false, cloudinary: true }))
         )
      )
      const { container } = render(
         <Harness>
            {(form) => <StepMedia form={form} disabled={false} />}
         </Harness>
      )

      expect(container.textContent).toContain(
         'JPG، PNG، WebP یا AVIF، هر تصویر حداکثر ۵ مگابایت'
      )
      expect(container.textContent).toContain('۱۲۰۰×۱۲۰۰')
   })
})

describe('Persian numerals', () => {
   it('formats the price with separators while typing, value stays numeric', async () => {
      render(
         <Harness defaults={{ price: 0, discount: 0, stock: 0 }}>
            {(form) => (
               <>
                  <StepPricing form={form} disabled={false} />
                  <Probe form={form} name="price" />
               </>
            )}
         </Harness>
      )

      const price = screen.getByLabelText('قیمت (تومان)')
      await user().type(price, '250000')
      expect(price).toHaveValue('۲۵۰٬۰۰۰')
      expect(screen.getByTestId('probe-price')).toHaveTextContent('250000')

      /* Editing in the middle keeps the caret after the same digit. */
      await user().clear(price)
      await user().type(price, '۱۲۵۰۰۰۰')
      expect(price).toHaveValue('۱٬۲۵۰٬۰۰۰')
      expect(screen.getByTestId('probe-price')).toHaveTextContent('1250000')
   })

   it('renders stepper numbers in Persian digits', () => {
      const { container } = render(
         <WizardStepper
            steps={[
               { id: 'a', label: 'یک' },
               { id: 'b', label: 'دو' },
               { id: 'c', label: 'سه' },
            ]}
            current={0}
            reachable={() => true}
            label="مرحله ۱ از ۳"
            onSelect={vi.fn()}
         />
      )
      expect(container.textContent).toContain('۲')
      expect(container.textContent).toContain('۳')
      expect(container.textContent).not.toMatch(/\d/)
   })

   it('labels stock in the product list', () => {
      render(
         <ProductsTable
            data={[
               {
                  id: 'p1',
                  title: 'Runner',
                  priceValue: 20_000,
                  discountValue: 0,
                  category: 'Shoes',
                  brand: 'Acme',
                  sales: 0,
                  stock: 25,
                  isAvailable: true,
                  image: null,
               },
            ]}
         />
      )
      /* Desktop cell and mobile card both carry the label. */
      expect(screen.getAllByText('موجودی: ۲۵')).toHaveLength(2)
   })
})
