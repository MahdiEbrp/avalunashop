/* eslint-disable @typescript-eslint/no-non-null-assertion -- Test fixtures use known indices from the rendered default settings. */
import { ContentSettingsForm } from '@/components/content/content-settings-form'
import { movePageSection } from '@/components/content/editable-pages-editor'
import {
   HomeSectionsEditor,
   reorderHomeSections,
} from '@/components/content/home-sections-editor'
import { type ContentDocument, defaultContent } from '@/lib/content-schema'
import {
   fireEvent,
   render,
   screen,
   waitFor,
   within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/components/admin/shared/image-upload', () => ({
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
const openTab = (label: string) =>
   fireEvent.click(screen.getByRole('button', { name: label }))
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
   it('filters content sections by words such as Instagram and jumps to contact fields', async () => {
      const user = userEvent.setup()
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)

      await user.type(
         screen.getByRole('searchbox', {
            name: 'جستجو در بخش‌های محتوای فروشگاه',
         }),
         'اینستاگرام'
      )
      const contactTab = screen.getByRole('button', {
         name: 'تماس و شبکه‌های اجتماعی',
      })
      expect(contactTab).toBeInTheDocument()
      expect(
         screen.queryByRole('button', { name: 'اطلاعیه' })
      ).not.toBeInTheDocument()
      /* No click needed: searching jumps straight to the matching section. */
      expect(contactTab).toHaveAttribute('aria-current', 'page')
      expect(screen.getByLabelText('ایمیل')).toBeInTheDocument()
   })

   it('keeps group controls exclusive to footer, adds/reorders/hides groups and saves group IDs', async () => {
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)
      openTab('منوها')
      const header = screen.getByRole('heading', { name: 'منوی سربرگ' })
         .parentElement!.parentElement!
      const drawer = screen.getByRole('heading', { name: 'منوی کشویی موبایل' })
         .parentElement!.parentElement!
      const bottom = screen.getByRole('heading', { name: 'نوار پایین موبایل' })
         .parentElement!.parentElement!
      for (const region of [header, drawer, bottom]) {
         expect(
            within(region).queryByRole('combobox', { name: /گروه پیوند/ })
         ).not.toBeInTheDocument()
      }
      openTab('فوتر')
      fireEvent.click(screen.getByRole('button', { name: 'افزودن گروه' }))
      fireEvent.change(screen.getByRole('textbox', { name: 'عنوان گروه 4' }), {
         target: { value: 'ویژه‌ها' },
      })
      fireEvent.click(
         screen.getByRole('checkbox', { name: 'نمایش گروه ویژه‌ها' })
      )
      fireEvent.click(
         screen.getByRole('button', { name: 'گروه ویژه‌ها به بالا' })
      )
      expect(screen.getByRole('textbox', { name: 'عنوان گروه 3' })).toHaveValue(
         'ویژه‌ها'
      )
      const footer = screen.getByRole('heading', { name: 'پیوندهای پابرگ' })
         .parentElement!.parentElement!
      const firstLink = within(footer).getByRole('combobox', {
         name: 'گروه پیوند پرسش‌های متداول',
      })
      await userEvent.setup({ pointerEventsCheck: 0 }).click(firstLink)
      await userEvent
         .setup({ pointerEventsCheck: 0 })
         .click(await screen.findByRole('option', { name: 'درباره ما' }))
      expect(firstLink).toHaveTextContent('درباره ما')
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => {
         expect(globalThis.fetch).toHaveBeenCalled()
      })
      const request = vi.mocked(globalThis.fetch).mock.calls[0][1]
      if (typeof request?.body !== 'string')
         throw new Error('Missing JSON body')
      const body = JSON.parse(request.body) as ContentDocument
      expect(
         body.content.footerGroups.find((group) => group.title === 'ویژه‌ها')
      ).toMatchObject({ visible: false, sortOrder: 2 })
      expect(body.content.menus.footer[0].group).toBe('about')
   })

   it('preserves legacy title-based links when renaming their group', async () => {
      const legacy: ContentDocument = {
         ...initial,
         content: {
            ...defaultContent,
            menus: {
               ...defaultContent.menus,
               footer: defaultContent.menus.footer.map((item) =>
                  item.href === '/faq'
                     ? { ...item, group: 'خدمات مشتریان' }
                     : item
               ),
            },
         },
      }
      render(<ContentSettingsForm initialDocument={legacy} categories={[]} />)
      openTab('فوتر')
      fireEvent.change(screen.getByRole('textbox', { name: 'عنوان گروه 1' }), {
         target: { value: 'پشتیبانی کاربران' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => {
         expect(globalThis.fetch).toHaveBeenCalled()
      })
      const request = vi.mocked(globalThis.fetch).mock.calls[0][1]
      if (typeof request?.body !== 'string')
         throw new Error('Missing JSON body')
      const saved = JSON.parse(request.body) as ContentDocument
      expect(saved.content.footerGroups[0].title).toBe('پشتیبانی کاربران')
      expect(saved.content.menus.footer[0].group).toBe('support')
   })

   it('detaches deleted footer groups without removing their links and enforces the six-group cap', async () => {
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)
      openTab('فوتر')
      fireEvent.click(
         screen.getByRole('button', { name: 'حذف گروه خدمات مشتریان' })
      )
      expect(
         screen.getByRole('combobox', { name: 'گروه پیوند پرسش‌های متداول' })
      ).toHaveTextContent('بدون گروه (خودکار)')
      for (let index = 0; index < 4; index++) {
         fireEvent.click(screen.getByRole('button', { name: 'افزودن گروه' }))
      }
      expect(screen.getByRole('button', { name: 'افزودن گروه' })).toBeDisabled()
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => {
         expect(globalThis.fetch).toHaveBeenCalled()
      })
      const request = vi.mocked(globalThis.fetch).mock.calls[0][1]
      if (typeof request?.body !== 'string')
         throw new Error('Missing JSON body')
      const body = JSON.parse(request.body) as ContentDocument
      expect(body.content.menus.footer).toHaveLength(
         defaultContent.menus.footer.length
      )
      expect(
         body.content.menus.footer
            .filter((item) =>
               ['/faq', '/profile/orders', '/profile/tickets'].includes(
                  item.href
               )
            )
            .every((item) => item.group === '')
      ).toBe(true)
      expect(body.content.footerGroups).toHaveLength(6)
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
      /* App-install banner lives in the same tab, off until configured. */
      expect(
         screen.getByRole('checkbox', { name: 'فعال‌سازی بنر نصب اپ' })
      ).not.toBeChecked()
      fireEvent.click(
         screen.getByRole('checkbox', { name: 'فعال‌سازی بنر نصب اپ' })
      )
      fireEvent.change(screen.getByLabelText('پیوند اپ اندروید'), {
         target: { value: 'https://play.example/app' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => { expect(globalThis.fetch).toHaveBeenCalledTimes(1); })
      const savedBody = JSON.parse(
         (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body
      )
      expect(savedBody.content.appBanner).toEqual({
         enabled: true,
         title: '',
         subtitle: '',
         androidUrl: 'https://play.example/app',
         iosUrl: '',
      })
      openTab('منوها')
      const headerPreview = screen.getByRole('navigation', {
         name: 'پیش‌نمایش سربرگ',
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
      const iconUser = userEvent.setup()
      await iconUser.click(
         screen.getAllByRole('button', { name: 'آیکن' }).at(-1)!
      )
      await iconUser.type(
         await screen.findByPlaceholderText(/جستجوی آیکن/),
         'خانه'
      )
      await iconUser.click(
         await screen.findByRole('button', { name: 'home' })
      )
      expect(screen.queryByLabelText('گروه منو')).not.toBeInTheDocument()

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
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => { expect(globalThis.fetch).toHaveBeenCalledTimes(2); })
      openTab('فوتر')
      const footerSection = screen.getByRole('heading', {
         name: 'پیوندهای پابرگ',
      }).parentElement!.parentElement!
      fireEvent.click(
         within(footerSection).getAllByRole('button', { name: 'حذف' })[0]
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[0]
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[0]
      )
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[0]
      )
      expect(
         screen.getAllByRole('navigation', { name: /پیش‌نمایش/ })
      ).toHaveLength(1)
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => { expect(globalThis.fetch).toHaveBeenCalledTimes(3); })
      openTab('منوها')
      expect(
         screen.queryByLabelText('آیکن دسته آزمایشی')
      ).not.toBeInTheDocument()
      openTab('تماس و شبکه‌های اجتماعی')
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
      await iconUser.click(
         within(socialSection).getByRole('button', { name: 'آیکن' })
      )
      await iconUser.type(
         await screen.findByPlaceholderText(/جستجوی آیکن/),
         'پیام'
      )
      await iconUser.click(
         await screen.findByRole('button', { name: 'message-circle' })
      )
      fireEvent.click(screen.getByRole('button', { name: 'افزودن شبکه' }))
      const socialTitleInputs = within(socialSection).getAllByLabelText('عنوان')
      fireEvent.change(socialTitleInputs[0], {
         target: { value: 'عنوان به‌روزشده' },
      })
      fireEvent.change(
         within(socialSection).getAllByLabelText('پیوند امن')[0],
         { target: { value: 'https://social.example/updated' } }
      )
      await iconUser.click(
         within(socialSection).getAllByRole('button', { name: 'آیکن' })[0]
      )
      await iconUser.type(
         await screen.findByPlaceholderText(/جستجوی آیکن/),
         'پیام'
      )
      await iconUser.click(
         await screen.findByRole('button', { name: 'message-circle' })
      )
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
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      expect(
         await screen.findByText('تغییرات این بخش ذخیره شد.')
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
               {
                  id: 'section-2',
                  heading: 'بخش دوم',
                  body: 'متن دوم',
                  group: '',
               },
            ],
         },
         faq: {
            title: 'پرسش‌های پیش‌فرض',
            intro: 'مقدمه پرسش‌ها',
            updatedAt: null,
            sections: [
               {
                  id: 'section-1',
                  heading: 'پرسش یک',
                  body: 'پاسخ یک',
                  group: '',
               },
               {
                  id: 'section-2',
                  heading: 'پرسش دو',
                  body: 'پاسخ دو',
                  group: 'ارسال',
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
      openTab('صفحهٔ اصلی')
      fireEvent.change(screen.getByLabelText('عنوان بخش بنر اصلی'), {
         target: { value: 'ویترین تابستانی' },
      })
      fireEvent.change(screen.getByLabelText('متن بخش بنر اصلی'), {
         target: { value: 'توضیح ویترین' },
      })
      fireEvent.change(screen.getByLabelText('پیوند بخش بنر اصلی'), {
         target: { value: '' },
      })
      fireEvent.change(screen.getByLabelText('پیوند بخش بنر اصلی'), {
         target: { value: '/products' },
      })
      fireEvent.change(screen.getByLabelText('عنوان پیوند بنر اصلی'), {
         target: { value: 'دیدن محصولات' },
      })
      fireEvent.click(
         screen.getAllByRole('checkbox', { name: 'نمایش این بخش' })[0]
      )
      const shortcutsGroup = screen.getByRole('group', {
         name: 'دسته‌بندی‌های سریع',
      })
      fireEvent.click(
         within(shortcutsGroup).getByRole('button', { name: 'بالا' })
      )
      fireEvent.click(
         within(shortcutsGroup).getByRole('button', { name: 'پایین' })
      )
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => { expect(globalThis.fetch).toHaveBeenCalledTimes(1); })

      openTab('صفحات متنی')
      fireEvent.change(screen.getByLabelText('عنوان درباره ما'), {
         target: { value: 'داستان ما' },
      })
      fireEvent.change(screen.getByLabelText('مقدمه درباره ما'), {
         target: { value: 'مقدمه ویرایش‌شده' },
      })
      fireEvent.change(screen.getByLabelText('متن درباره ما، بخش 1'), {
         target: { value: 'متن سادهٔ چندخطی\nبا محتوای امن' },
      })
      const aboutSectionCard = (index: number) =>
         screen
            .getByLabelText(`عنوان درباره ما، بخش ${index}`)
            .closest('label')!.parentElement!
      fireEvent.click(
         within(aboutSectionCard(1)).getByRole('button', {
            name: 'جابجایی بخش به پایین',
         })
      )
      fireEvent.click(
         within(aboutSectionCard(2)).getByRole('button', {
            name: 'جابجایی بخش به بالا',
         })
      )
      const aboutGroup = screen.getByRole('group', { name: 'درباره ما' })
      fireEvent.click(
         within(aboutGroup).getByRole('button', { name: 'افزودن بخش' })
      )
      fireEvent.change(screen.getByLabelText('عنوان درباره ما، بخش 3'), {
         target: { value: 'بخش افزوده' },
      })
      fireEvent.change(screen.getByLabelText('متن درباره ما، بخش 3'), {
         target: { value: 'متن بخش افزوده' },
      })
      fireEvent.click(
         within(aboutSectionCard(3)).getByRole('button', { name: 'حذف بخش' })
      )
      fireEvent.click(
         within(aboutSectionCard(2)).getByRole('button', { name: 'حذف بخش' })
      )
      expect(
         within(aboutSectionCard(1)).getByRole('button', { name: 'حذف بخش' })
      ).toBeDisabled()

      const faqGroup = screen.getByRole('group', { name: 'پرسش‌های متداول' })
      const faqSectionCard = (index: number) =>
         screen
            .getByLabelText(`عنوان پرسش‌های متداول، بخش ${index}`)
            .closest('label')!.parentElement!
      fireEvent.click(
         within(faqSectionCard(2)).getByRole('button', {
            name: 'جابجایی بخش به بالا',
         })
      )
      fireEvent.change(screen.getByLabelText('گروه پرسش‌های متداول، بخش 1'), {
         target: { value: 'خرید' },
      })
      fireEvent.click(
         within(faqSectionCard(2)).getByRole('button', { name: 'حذف بخش' })
      )
      expect(
         within(faqSectionCard(1)).getByRole('button', { name: 'حذف بخش' })
      ).toBeDisabled()
      expect(faqGroup).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      expect(
         await screen.findByText('تغییرات این بخش ذخیره شد.')
      ).toBeInTheDocument()
      const [, homeRequest] = vi.mocked(globalThis.fetch).mock.calls[0]
      if (typeof homeRequest?.body !== 'string')
         throw new Error('Expected homepage JSON request body')
      const homePayload = JSON.parse(homeRequest.body) as {
         content: typeof defaultContent
      }
      const hero = homePayload.content.homepage.sections.find(
         (section) => section.id === 'hero'
      )
      expect(hero).toMatchObject({
         visible: false,
         heading: 'ویترین تابستانی',
         description: 'توضیح ویترین',
         href: '/products',
         linkLabel: 'دیدن محصولات',
      })

      openTab('صفحات متنی')
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => { expect(globalThis.fetch).toHaveBeenCalledTimes(2); })
      const [, request] = vi.mocked(globalThis.fetch).mock.calls[1]
      if (typeof request?.body !== 'string')
         throw new Error('Expected JSON request body')
      const payload = JSON.parse(request.body) as {
         content: typeof defaultContent
      }
      const aboutPage = payload.content.pages.about
      expect(aboutPage).toBeDefined()
      if (!aboutPage) throw new Error('Expected edited about page')
      expect(aboutPage).toMatchObject({
         title: 'داستان ما',
         intro: 'مقدمه ویرایش‌شده',
         sections: [{ body: 'متن سادهٔ چندخطی\nبا محتوای امن' }],
      })
      expect(aboutPage.updatedAt).toBeTruthy()
      const faqPage = payload.content.pages.faq
      expect(faqPage?.sections[0]).toMatchObject({ group: 'خرید' })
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
      openTab('منوها')
      expect(screen.getAllByText('مورد نمایانی وجود ندارد.')).toHaveLength(1)
      fireEvent.click(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[0]
      )
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      expect(
         await screen.findByText('ذخیره ناموفق: ذخیره انجام نشد')
      ).toBeInTheDocument()
   })
   it('keeps a single versioned document across tabs and warns before leaving with unsaved changes', async () => {
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)
      expect(screen.queryByText('تغییرات ذخیره‌نشده دارید')).toBeNull()
      fireEvent.change(screen.getByLabelText('متن اطلاعیه'), {
         target: { value: 'متن جدید' },
      })
      expect(screen.getByText('تغییرات ذخیره‌نشده دارید')).toBeInTheDocument()
      const leaving = new Event('beforeunload', { cancelable: true })
      globalThis.dispatchEvent(leaving)
      expect(leaving.defaultPrevented).toBe(true)
      openTab('منوها')
      expect(globalThis.location.search).toContain('tab=menus')
      expect(screen.queryByLabelText('متن اطلاعیه')).toBeNull()
      openTab('اطلاعیه')
      expect(screen.getByLabelText('متن اطلاعیه')).toHaveValue('متن جدید')
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      await waitFor(() => {
         expect(screen.queryByText('تغییرات ذخیره‌نشده دارید')).toBeNull()
      })
      const request = vi.mocked(globalThis.fetch).mock.calls[0][1]
      if (typeof request?.body !== 'string')
         throw new Error('Missing JSON body')
      expect(JSON.parse(request.body)).toMatchObject({
         revision: 'test-revision',
         content: { announcement: { text: 'متن جدید' } },
      })
   })

   it('shows API conflicts and keeps the editor usable when save fails', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
         ok: false,
         json: () => Promise.resolve({ message: 'CONTENT_CONFLICT' }),
      })
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)
      fireEvent.change(screen.getByLabelText('متن اطلاعیه'), {
         target: { value: 'ویرایش برای آزمون تعارض' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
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
      openTab('منوها')
      expect(
         screen.getAllByRole('button', { name: 'افزودن پیوند' })[0]
      ).toBeDisabled()
      fireEvent.change(screen.getAllByLabelText('عنوان')[0], {
         target: { value: 'تغییر آزمایشی' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'ذخیره تغییرات این بخش' }))
      expect(await screen.findByText('ذخیره ناموفق')).toBeInTheDocument()
   })
   it('does not permit hiding or removing the cart, category and account actions', () => {
      render(<ContentSettingsForm initialDocument={initial} categories={[]} />)
      openTab('منوها')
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

describe('storefront section ordering helper boundaries', () => {
   it('clears an optional homepage destination link', () => {
      const onChange = vi.fn()
      render(
         <HomeSectionsEditor
            sections={defaultContent.homepage.sections.map((section) =>
               section.id === 'hero'
                  ? { ...section, href: '/products' }
                  : section
            )}
            onChange={onChange}
         />
      )
      fireEvent.change(screen.getByLabelText('پیوند بخش بنر اصلی'), {
         target: { value: '' },
      })
      expect(onChange).toHaveBeenCalledWith(
         expect.arrayContaining([
            expect.objectContaining({ id: 'hero', href: null }),
         ])
      )
   })

   it('reorders bounded homepage and page sections and ignores invalid indexes', () => {
      const homeSections = defaultContent.homepage.sections
      expect(reorderHomeSections(homeSections, 0, -1)).toBe(homeSections)
      expect(reorderHomeSections(homeSections, homeSections.length, 1)).toBe(
         homeSections
      )
      expect(reorderHomeSections(homeSections, homeSections.length, -1)).toBe(
         homeSections
      )
      const movedHome = reorderHomeSections(homeSections, 1, -1)
      expect(movedHome[0]?.id).toBe(homeSections[1]?.id)
      expect(movedHome.map((section) => section.sortOrder)).toEqual(
         homeSections.map((_, index) => index)
      )

      const page = {
         title: 'درباره',
         intro: '',
         updatedAt: null,
         sections: [
            { id: 'one', heading: 'یک', body: 'متن', group: '' },
            { id: 'two', heading: 'دو', body: 'متن', group: '' },
         ],
      }
      const onChange = vi.fn()
      movePageSection('about', 0, -1, page, {}, onChange)
      expect(onChange).not.toHaveBeenCalled()
      movePageSection('about', page.sections.length, -1, page, {}, onChange)
      expect(onChange).not.toHaveBeenCalled()
      movePageSection('about', 1, -1, page, {}, onChange)
      expect(onChange).toHaveBeenCalledWith(
         expect.objectContaining({
            about: expect.objectContaining({
               sections: [page.sections[1], page.sections[0]],
            }),
         })
      )
   })
})
/* eslint-enable @typescript-eslint/no-non-null-assertion -- Scope assertion exception to the test file only. */
