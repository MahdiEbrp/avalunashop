import { BrandForm } from '@/app/admin/(dashboard)/brands/[brandId]/components/brand-form'
import { CodeForm } from '@/app/admin/(dashboard)/codes/components/code-form'
import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')
   return {
      ...actual,
      ...navigation,
      useParams: () => ({ brandId: 'new' }),
      usePathname: () => '/',
   }
})

vi.mock('react-hot-toast', () => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}))

const user = () => userEvent.setup({ pointerEventsCheck: 0 })

describe('wizard silent validation', () => {
   it('shows a Persian alert when a boolean gate refuses', async () => {
      render(
         <AdminWizard
            submitLabel="ذخیره"
            steps={[
               {
                  id: 'a',
                  label: 'گام یک',
                  validate: () => false,
                  content: <input aria-label="فیلد" />,
               },
               { id: 'b', label: 'بازبینی', content: <p>مرور</p> },
            ]}
         />
      )
      await user().click(screen.getByRole('button', { name: /ادامه/ }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'این مرحله کامل نیست'
      )
      expect(screen.queryByText('مرور')).not.toBeInTheDocument()
   })

   it('Enter in a field advances instead of submitting past review', async () => {
      const onSubmit = vi.fn((event: React.SyntheticEvent) => {
         event.preventDefault()
      })
      render(
         <form onSubmit={onSubmit}>
            <AdminWizard
               submitLabel="ذخیره"
               steps={[
                  {
                     id: 'a',
                     label: 'گام یک',
                     content: <input aria-label="فیلد" />,
                  },
                  { id: 'b', label: 'بازبینی', content: <p>مرور نهایی</p> },
               ]}
            />
         </form>
      )
      await user().type(screen.getByLabelText('فیلد'), 'متن{enter}')
      expect(await screen.findByText('مرور نهایی')).toBeInTheDocument()
      expect(onSubmit).not.toHaveBeenCalled()
   })
})

describe('discount code field errors', () => {
   it('empty code and 0% error visibly with required marks', async () => {
      render(<CodeForm />)
      expect(screen.getAllByText('*').length).toBeGreaterThan(0)
      const percent = screen.getByRole('spinbutton', {
         name: /درصد تخفیف/,
      })
      await user().clear(percent)
      await user().type(percent, '0')
      await user().click(
         screen.getByRole('button', { name: 'ادامه: اعتبار و محدودیت' })
      )
      expect(
         await screen.findByText(/کد تخفیف را وارد کنید/)
      ).toBeInTheDocument()
      expect(screen.getByText(/۰٪ معتبر نیست/)).toBeInTheDocument()
   })

   it('missing validity range errors visibly', async () => {
      render(<CodeForm />)
      await user().type(
         screen.getByRole('textbox', { name: /کد تخفیف/ }),
         'WINTER20'
      )
      await user().click(
         screen.getByRole('button', { name: 'ادامه: اعتبار و محدودیت' })
      )
      await user().click(
         screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
      )
      expect(
         await screen.findByText(/بازهٔ اعتبار را انتخاب کنید/)
      ).toBeInTheDocument()
   })
})

describe('brand image step and review', () => {
   it('guidance once, square preview, review slug/status/sizes', async () => {
      render(
         <BrandForm
            initialData={{
               id: 'br1',
               title: 'آوالونا',
               description: 'جوراب‌های رنگی',
               logo: 'https://cdn.example/logo.png',
            }}
         />
      )
      await user().click(screen.getByRole('button', { name: /ادامه/ }))
      expect(await screen.findByText(/مربع ۵۱۲×۵۱۲/)).toBeInTheDocument()
      expect(
         screen.queryByText(/از کتابخانه انتخاب کنید یا تصویر تازه‌ای/)
      ).not.toBeInTheDocument()
      await user().click(
         screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
      )
      expect(await screen.findByText('نشانی در فروشگاه')).toBeInTheDocument()
      expect(screen.getByText(/فعال — در فروشگاه/)).toBeInTheDocument()
      expect(screen.getAllByText('جوراب‌های رنگی').length).toBeGreaterThan(0)
      expect(screen.getByText('اندازهٔ کارت محصول')).toBeInTheDocument()
      expect(
         screen.getByText('اندازهٔ نوار برندها در صفحهٔ اصلی')
      ).toBeInTheDocument()
   })

   it('empty title shows Persian required error', async () => {
      render(<BrandForm initialData={null} />)
      await user().click(screen.getByRole('button', { name: /ادامه/ }))
      expect(
         await screen.findByText(/نام برند را وارد کنید/)
      ).toBeInTheDocument()
   })
})

describe('wizard never auto-saves', () => {
   const renderWizard = () => {
      const onSubmit = vi.fn((event: React.SyntheticEvent) => {
         event.preventDefault()
      })
      render(
         <form onSubmit={onSubmit}>
            <AdminWizard
               submitLabel="ذخیره نهایی"
               steps={[
                  {
                     id: 'a',
                     label: 'تصویر',
                     content: <input aria-label="فیلد" />,
                  },
                  {
                     id: 'b',
                     label: 'بازبینی و ذخیره',
                     content: <input aria-label="فیلد بازبینی" />,
                  },
               ]}
            />
         </form>
      )
      return onSubmit
   }

   it('continue to review does not submit; only save button does', async () => {
      const onSubmit = renderWizard()
      const continueButton = screen.getByRole('button', { name: /ادامه/ })
      expect(continueButton).toHaveAttribute('type', 'button')
      await user().click(continueButton)
      const save = await screen.findByRole('button', {
         name: 'ذخیره نهایی',
      })
      expect(save).toHaveAttribute('type', 'submit')
      /* The morphing-node bug: submit must be a different DOM node. */
      expect(save).not.toBe(continueButton)
      expect(onSubmit).not.toHaveBeenCalled()
      await user().click(save)
      expect(onSubmit).toHaveBeenCalledTimes(1)
   })

   it('Enter on the review step does not submit', async () => {
      const onSubmit = renderWizard()
      await user().click(screen.getByRole('button', { name: /ادامه/ }))
      await user().type(
         await screen.findByLabelText('فیلد بازبینی'),
         'متن{enter}'
      )
      expect(onSubmit).not.toHaveBeenCalled()
   })
})

describe('wizard fits small screens', () => {
   it('shell and stepper carry overflow guards', () => {
      const { container } = render(
         <AdminWizard
            submitLabel="ذخیره"
            steps={[
               { id: 'a', label: 'گام یک', content: <p>الف</p> },
               { id: 'b', label: 'بازبینی', content: <p>ب</p> },
            ]}
         />
      )
      const shell = container.firstElementChild
      expect(shell?.className).toContain('max-w-full')
      expect(shell?.className).toContain('overflow-x-clip')
      expect(shell?.className).toContain('min-w-0')
      const nav = container.querySelector('nav')
      expect(nav?.className).toContain('max-w-')
      expect(container.querySelector('ol')?.className).toContain(
         'overflow-x-auto'
      )
   })
})
