/* eslint-disable @typescript-eslint/no-non-null-assertion -- Test fixtures use known indices from the rendered default settings. */
import { ContentSettingsForm } from '@/components/content/content-settings-form'
import { type ContentDocument, defaultContent } from '@/lib/content-schema'
import { fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('@/app/admin/(dashboard)/components/image-upload', () => ({
   default: ({
      onChange,
      onRemove,
   }: {
      onChange: (url: string) => void
      onRemove: (url: string) => void
   }) => (
      <>
         <button
            type="button"
            onClick={() => {
               onChange('/uploads/badge.webp')
            }}
         >
            آپلود تصویر آزمایشی
         </button>
         <button
            type="button"
            onClick={() => {
               onRemove('/uploads/badge.webp')
            }}
         >
            حذف تصویر آزمایشی
         </button>
      </>
   ),
}))
const initial: ContentDocument = {
   revision: 'test-revision',
   content: defaultContent,
}
const categories = [{ id: 'cat-test', title: 'دسته آزمایشی' }]
describe('owner content settings editing workflow', () => {
   beforeEach(() => {
      globalThis.fetch = vi.fn().mockResolvedValue({
         ok: true,
         json: () =>
            Promise.resolve({
               revision: 'saved-revision',
               content: defaultContent,
            }),
      })
   })
   it('edits announcement schedule, all menus, contact, social/trust marks and saves without deploying', async () => {
      render(
         <ContentSettingsForm
            initialDocument={initial}
            categories={categories}
         />
      )
      fireEvent.click(
         screen.getByRole('checkbox', { name: 'فعال‌سازی اطلاعیه' })
      )
      fireEvent.change(screen.getByLabelText('متن اطلاعیه'), {
         target: { value: 'اعلان تست' },
      })
      fireEvent.change(screen.getByLabelText('پیوند امن'), {
         target: { value: '//unsafe.test' },
      })
      expect(screen.getByText(/فقط مسیر داخلی/)).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('پیوند امن'), {
         target: { value: '/contact' },
      })
      const dateInputs = screen.getAllByLabelText(/زمان‌بندی/)
      fireEvent.change(dateInputs[0], {
         target: { value: '2026-12-01T09:00' },
      })
      fireEvent.change(dateInputs[1], {
         target: { value: '2026-12-02T09:00' },
      })
      fireEvent.change(dateInputs[0], { target: { value: '' } })
      fireEvent.change(dateInputs[1], { target: { value: '' } })
      const headerPreview = screen.getByRole('navigation', {
         name: 'پیش‌نمایش header',
      })
      const headerSection = screen.getByRole('heading', { name: 'منوی سربرگ' })
         .parentElement!.parentElement!
      fireEvent.click(within(headerSection).getAllByRole('checkbox')[0])
      fireEvent.click(within(headerSection).getAllByRole('checkbox')[0])
      expect(within(headerPreview).getAllByRole('link')).toHaveLength(
         defaultContent.menus.header.length
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[0]
      )
      fireEvent.change(screen.getAllByLabelText('عنوان').at(-1)!, {
         target: { value: 'پیوند آزمایشی' },
      })
      fireEvent.change(screen.getAllByLabelText('پیوند').at(-1)!, {
         target: { value: '/about' },
      })
      fireEvent.change(screen.getAllByLabelText('آیکن').at(-1)!, {
         target: { value: 'home' },
      })
      fireEvent.change(screen.getAllByLabelText('گروه منو').at(-1)!, {
         target: { value: 'دسته آزمایش' },
      })
      fireEvent.click(
         screen.getAllByRole('button', { name: 'جابجایی به بالا' })[1]
      )
      fireEvent.click(
         within(headerPreview.parentElement!.parentElement!).getAllByRole(
            'button',
            { name: 'جابجایی به بالا' }
         )[0]
      )
      fireEvent.click(
         within(headerPreview.parentElement!.parentElement!)
            .getAllByRole('button', { name: 'جابجایی به پایین' })
            .at(-1)!
      )
      const footerSection = screen.getByRole('heading', {
         name: 'پیوندهای پابرگ',
      }).parentElement!.parentElement!
      fireEvent.click(
         within(footerSection).getAllByRole('button', { name: 'حذف' })[0]
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[1]
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[2]
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[3]
      )
      expect(
         screen.getAllByRole('navigation', { name: /پیش‌نمایش/ })
      ).toHaveLength(4)
      expect(screen.getByLabelText('آیکن دسته آزمایشی')).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('آیکن دسته آزمایشی'), {
         target: { value: 'bag' },
      })
      fireEvent.change(screen.getByLabelText('ایمیل'), {
         target: { value: 'owner@example.test' },
      })
      fireEvent.change(screen.getByLabelText('تلفن'), {
         target: { value: '+201234567890' },
      })
      fireEvent.change(screen.getByLabelText('ساعات پاسخگویی'), {
         target: { value: '۹ تا ۱۷' },
      })
      fireEvent.change(screen.getByLabelText('نشانی'), {
         target: { value: 'نشانی آزمایشی' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'افزودن شبکه' }))
      const socialSection = screen.getByRole('heading', {
         name: 'شبکه‌های اجتماعی',
      }).parentElement!
      fireEvent.change(within(socialSection).getByLabelText('عنوان'), {
         target: { value: 'شبکه اصلی' },
      })
      const socialHref = screen.getAllByLabelText('پیوند امن').at(-1)!
      fireEvent.change(socialHref, {
         target: { value: 'https://social.example/shop' },
      })
      fireEvent.change(within(socialSection).getByLabelText('آیکن'), {
         target: { value: 'instagram' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'افزودن شبکه' }))
      const socialTitleInputs = within(socialSection).getAllByLabelText('عنوان')
      fireEvent.change(socialTitleInputs[0], {
         target: { value: 'عنوان به‌روزشده' },
      })
      fireEvent.change(
         within(socialSection).getAllByLabelText('پیوند امن')[0],
         { target: { value: 'https://social.example/updated' } }
      )
      fireEvent.change(within(socialSection).getAllByLabelText('آیکن')[0], {
         target: { value: 'instagram' },
      })
      fireEvent.click(
         within(socialSection).getAllByRole('button', { name: 'حذف' }).at(-1)!
      )
      fireEvent.click(screen.getByRole('button', { name: 'افزودن نشان' }))
      const trustSection = screen.getByRole('heading', {
         name: 'نشان‌های اعتماد و مجوز',
      }).parentElement!
      fireEvent.change(within(trustSection).getByLabelText('عنوان نشان'), {
         target: { value: 'نشان واقعی' },
      })
      fireEvent.change(within(trustSection).getByLabelText('پیوند نشان'), {
         target: { value: 'https://verify.example' },
      })
      fireEvent.click(
         screen.getByRole('button', { name: 'آپلود تصویر آزمایشی' })
      )
      fireEvent.click(screen.getByRole('button', { name: 'حذف تصویر آزمایشی' }))
      fireEvent.click(
         screen.getByRole('button', { name: 'آپلود تصویر آزمایشی' })
      )
      fireEvent.click(screen.getByRole('button', { name: 'افزودن نشان' }))
      fireEvent.change(
         within(trustSection).getAllByLabelText('عنوان نشان')[0],
         { target: { value: 'عنوان نشان به‌روز' } }
      )
      fireEvent.change(
         within(trustSection).getAllByLabelText('پیوند نشان')[0],
         { target: { value: 'https://verify.example/updated' } }
      )
      fireEvent.click(
         within(trustSection).getAllByRole('button', {
            name: 'حذف تصویر آزمایشی',
         })[0]
      )
      fireEvent.click(
         within(trustSection).getAllByRole('button', {
            name: 'آپلود تصویر آزمایشی',
         })[0]
      )
      fireEvent.click(
         within(trustSection)
            .getAllByRole('button', { name: 'حذف نشان' })
            .at(-1)!
      )
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      expect(
         await screen.findByText('تغییرات ذخیره شد و در فروشگاه اعمال می‌شود.')
      ).toBeInTheDocument()
      expect(globalThis.fetch).toHaveBeenCalledWith(
         '/api/admin/settings/content',
         expect.objectContaining({ method: 'PUT' })
      )
   })
   it('edits homepage layout and long-form page copy through the versioned content API', async () => {
      const pageDefaults = {
         about: {
            title: 'درباره پیش‌فرض',
            intro: 'مقدمه پیش‌فرض',
            updatedAt: null,
            sections: [
               {
                  id: 'section-1',
                  heading: 'بخش پیش‌فرض',
                  body: 'متن بلند',
                  group: '',
               },
            ],
         },
      }
      render(
         <ContentSettingsForm
            initialDocument={initial}
            categories={categories}
            pageDefaults={pageDefaults}
         />
      )
      fireEvent.change(screen.getByLabelText('عنوان بخش بنر اصلی'), {
         target: { value: 'ویترین تابستانی' },
      })
      fireEvent.click(
         screen.getAllByRole('checkbox', { name: 'نمایش این بخش' })[0]
      )
      fireEvent.change(screen.getByLabelText('عنوان درباره ما'), {
         target: { value: 'داستان ما' },
      })
      fireEvent.change(screen.getByLabelText('متن درباره ما، بخش 1'), {
         target: { value: 'متن سادهٔ چندخطی\nبا محتوای امن' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      expect(
         await screen.findByText('تغییرات ذخیره شد و در فروشگاه اعمال می‌شود.')
      ).toBeInTheDocument()
      const [, request] = vi.mocked(globalThis.fetch).mock.calls[0]
      if (typeof request?.body !== 'string')
         throw new Error('Expected JSON request body')
      const payload = JSON.parse(request.body) as {
         content: typeof defaultContent
      }
      expect(payload.content.homepage.sections[0]).toMatchObject({
         id: 'hero',
         visible: false,
         heading: 'ویترین تابستانی',
      })
      const aboutPage = payload.content.pages.about
      expect(aboutPage).toBeDefined()
      if (!aboutPage) throw new Error('Expected edited about page')
      expect(aboutPage).toMatchObject({
         title: 'داستان ما',
         sections: [{ body: 'متن سادهٔ چندخطی\nبا محتوای امن' }],
      })
      expect(aboutPage.updatedAt).toBeTruthy()
   })
   it('renders empty visible menu state and reports fallback server save errors', async () => {
      globalThis.fetch = vi
         .fn()
         .mockResolvedValue({ ok: false, json: () => Promise.resolve({}) })
      const content = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            drawer: defaultContent.menus.drawer.map((item) => ({
               ...item,
               visible: false,
            })),
         },
      }
      render(
         <ContentSettingsForm
            initialDocument={{ revision: 'r', content }}
            categories={[]}
         />
      )
      expect(screen.getAllByText('مورد نمایانی وجود ندارد.')).toHaveLength(1)
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      expect(
         await screen.findByText('ذخیره ناموفق: ذخیره انجام نشد')
      ).toBeInTheDocument()
   })
   it('shows API conflicts and keeps the editor usable when save fails', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
         ok: false,
         json: () => Promise.resolve({ message: 'CONTENT_CONFLICT' }),
      })
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      expect(
         await screen.findByText('ذخیره ناموفق: CONTENT_CONFLICT')
      ).toBeInTheDocument()
   })
   it('reports unexpected fetch failures and disables adding links at a region limit', async () => {
      globalThis.fetch = vi.fn().mockRejectedValue('offline')
      const content = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            header: Array.from({ length: 30 }, (_, i) => ({
               ...defaultContent.menus.header[0],
               id: `item-${i}`,
               sortOrder: i,
            })),
         },
      }
      render(
         <ContentSettingsForm
            initialDocument={{ revision: 'r', content }}
            categories={[]}
         />
      )
      expect(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[0]
      ).toBeDisabled()
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      expect(await screen.findByText('ذخیره ناموفق')).toBeInTheDocument()
   })
   it('does not permit hiding or removing the cart, category and account actions', () => {
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)
      const bottom = screen.getByRole('heading', { name: 'نوار پایین موبایل' })
         .parentElement?.parentElement
      expect(bottom).toBeTruthy()
      const toggles = within(bottom!).getAllByRole('checkbox')
      expect(
         toggles.filter((toggle) => (toggle as HTMLInputElement).disabled)
      ).toHaveLength(3)
      expect(
         within(bottom!)
            .getAllByRole('button', { name: 'حذف' })
            .filter((button) => (button as HTMLButtonElement).disabled)
      ).toHaveLength(3)
   })
})
/* eslint-enable @typescript-eslint/no-non-null-assertion -- Scope assertion exception to the test file only. */
