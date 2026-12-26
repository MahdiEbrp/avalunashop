import { BlogEditor } from '@/app/admin/(dashboard)/blogs/blog-editor'
import {
   applyMarkdown,
   countWords,
   readingMinutes,
} from '@/app/admin/(dashboard)/blogs/blog-markdown'
import {
   fireEvent,
   render,
   screen,
   waitFor,
   within,
} from '@testing-library/react'

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/components/admin/shared/media-field', () => ({
   MediaField: ({ onChange }: { onChange: (url: string) => void }) => (
      <button
         type="button"
         onClick={() => {
            onChange('/uploads/new.webp')
         }}
      >
         انتخاب تصویر جلد
      </button>
   ),
}))

const authors = [{ id: 'a1', name: 'نویسنده', email: 'author@example.test' }]

const initial = {
   slug: 'old-slug',
   title: 'عنوان قدیمی',
   image: '/uploads/old.webp',
   description: 'خلاصه قدیمی',
   content: '# متن قدیمی',
   categories: ['خبر'],
   keywords: ['کلمه'],
   authorId: 'a1',
   isPublished: true,
   publishedAt: null,
}

function fillRequired() {
   fireEvent.change(screen.getByLabelText('عنوان مقاله'), {
      target: { value: 'راهنمای جدید' },
   })
   fireEvent.click(screen.getByRole('button', { name: 'انتخاب تصویر جلد' }))
   fireEvent.change(screen.getByLabelText('خلاصه'), {
      target: { value: 'خلاصه' },
   })
   fireEvent.change(screen.getByLabelText('متن مقاله'), {
      target: { value: '# مقاله' },
   })
}

function addChip(label: string, text: string) {
   const input = screen.getByLabelText(label)
   fireEvent.change(input, { target: { value: text } })
   fireEvent.keyDown(input, { key: 'Enter' })
}

function lastBody() {
   const call = vi.mocked(globalThis.fetch).mock.calls.at(-1)
   if (!call) throw new Error('Expected a blog request')
   const [url, options] = call
   if (typeof options?.body !== 'string')
      throw new Error('Expected JSON request body')
   return { url, body: JSON.parse(options.body) as Record<string, unknown> }
}

beforeEach(() => {
   vi.clearAllMocks()
   globalThis.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
})

describe('admin blog editor', () => {
   it('publishes a scheduled article with chips and normalized slug', async () => {
      render(<BlogEditor initial={null} authors={authors} />)
      fillRequired()
      addChip('دسته‌بندی‌ها', 'راهنمای خرید')
      addChip('کلیدواژه‌ها', 'راهنما')
      fireEvent.change(screen.getByLabelText(/زمان انتشار/), {
         target: { value: '2030-01-01T10:00' },
      })
      /* The schedule is echoed back in Jalali, not mm/dd/yyyy. */
      expect(screen.getByText(/۱۴۰۸/)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'انتشار' }))
      await waitFor(() => {
         expect(globalThis.fetch).toHaveBeenCalledOnce()
      })
      const { url, body } = lastBody()
      expect(url).toBe('/api/admin/blogs')
      expect(body).toMatchObject({
         slug: 'راهنمای-جدید',
         image: '/uploads/new.webp',
         categories: ['راهنمای خرید'],
         keywords: ['راهنما'],
         isPublished: true,
         publishedAt: '2030-01-01T10:00:00.000Z',
      })
      expect(router.push).toHaveBeenCalledWith('/admin/blogs')
   })

   it('saves a draft with isPublished false and shows the dirty state', async () => {
      render(<BlogEditor initial={null} authors={authors} />)
      expect(screen.getByText('همهٔ تغییرات ذخیره شده است')).toBeInTheDocument()
      fillRequired()
      expect(screen.getByText('تغییرات ذخیره‌نشده')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }))
      await waitFor(() => {
         expect(globalThis.fetch).toHaveBeenCalledOnce()
      })
      expect(lastBody().body).toMatchObject({ isPublished: false })
   })

   it('keeps spaces inside chip entries typed character by character', () => {
      /* Regression: the old per-line textarea re-trimmed its controlled
         value on every keystroke, fusing «راهنمای خرید» into
         «راهنمایخرید». The chip draft is never rewritten while typing. */
      render(<BlogEditor initial={null} authors={authors} />)
      const input = screen.getByLabelText('دسته‌بندی‌ها')
      for (const value of ['راهنمای', 'راهنمای ', 'راهنمای خرید'])
         fireEvent.change(input, { target: { value } })
      fireEvent.keyDown(input, { key: 'Enter' })
      expect(screen.getByText('راهنمای خرید')).toBeInTheDocument()
      expect(screen.queryByText('راهنمایخرید')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'حذف راهنمای خرید' }))
      expect(screen.queryByText('راهنمای خرید')).not.toBeInTheDocument()
   })

   it('inserts markdown from the toolbar and previews it safely', () => {
      render(<BlogEditor initial={null} authors={authors} />)
      const content = screen.getByLabelText<HTMLTextAreaElement>('متن مقاله')
      fireEvent.change(content, { target: { value: 'سلام دنیا' } })
      content.setSelectionRange(0, 4)
      fireEvent.click(screen.getByRole('button', { name: 'پررنگ' }))
      expect(content.value).toBe('**سلام** دنیا')
      fireEvent.change(content, {
         target: {
            value: '## تیتر\n\nمتن **پررنگ** و [پیوند](javascript:alert(1))',
         },
      })
      fireEvent.click(screen.getByRole('tab', { name: 'پیش‌نمایش' }))
      expect(screen.getByRole('heading', { name: 'تیتر' })).toBeInTheDocument()
      expect(screen.getByText('پررنگ').tagName).toBe('STRONG')
      /* Unsafe link targets render as plain text, never as an anchor. */
      expect(screen.queryByRole('link', { name: 'پیوند' })).toBeNull()
      expect(screen.getByText(/پیوند/)).toBeInTheDocument()
   })

   it('previews a real post whose headings touch their paragraphs', () => {
      /* Regression from production: heading + paragraph separated by a
         single newline rendered literally («## پاییز: …») because the
         old parser only recognized a heading alone in its block. */
      render(<BlogEditor initial={null} authors={authors} />)
      const body = [
         'جوراب شاید کوچک‌ترین بخش استایل شما باشد.',
         '',
         '## بهار و تابستان: سبک و خنک',
         'در فصل‌های گرم، جوراب نخی نازک بهترین انتخاب است.',
         '',
         '## پاییز: تعادل گرما و راحتی',
         'پاییز فصل جوراب‌های ساقدار نخی است.',
         '',
         '## سه نکته برای عمر بیشتر جوراب',
         '- جوراب را پشت‌ورو بشویید.',
         '- از خشک‌کن با حرارت بالا پرهیز کنید.',
         '',
         '## جمع‌بندی',
         'با انتخاب جنس مناسب هر فصل، راحت‌ترید.',
      ].join('\n')
      fireEvent.change(screen.getByLabelText('متن مقاله'), {
         target: { value: body },
      })
      fireEvent.click(screen.getByRole('tab', { name: 'پیش‌نمایش' }))
      for (const heading of [
         'بهار و تابستان: سبک و خنک',
         'پاییز: تعادل گرما و راحتی',
         'سه نکته برای عمر بیشتر جوراب',
         'جمع‌بندی',
      ])
         expect(
            screen.getByRole('heading', { name: heading })
         ).toBeInTheDocument()
      expect(screen.getAllByRole('listitem')).toHaveLength(2)
      expect(screen.queryByText(/##/)).not.toBeInTheDocument()
      expect(screen.queryByText(/^- /)).not.toBeInTheDocument()
   })

   it('saves a draft without a cover while publish stays gated', async () => {
      render(<BlogEditor initial={null} authors={authors} />)
      fireEvent.change(screen.getByLabelText('عنوان مقاله'), {
         target: { value: 'پیش‌نویس بدون جلد' },
      })
      expect(
         screen.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' })
      ).toBeEnabled()
      expect(screen.getByRole('button', { name: 'انتشار' })).toBeDisabled()
      expect(screen.getByText(/پیش‌نویس قابل ذخیره است/)).toHaveTextContent(
         'تصویر جلد'
      )
      fireEvent.click(screen.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }))
      await waitFor(() => {
         expect(globalThis.fetch).toHaveBeenCalledOnce()
      })
      expect(lastBody().body).toMatchObject({
         image: '',
         isPublished: false,
      })
   })

   it('shows why saving is disabled and disables it without authors', () => {
      const { rerender } = render(
         <BlogEditor initial={null} authors={authors} />
      )
      expect(screen.getByRole('button', { name: 'انتشار' })).toBeDisabled()
      expect(
         screen.getByText(/برای ذخیره، این‌ها را کامل کنید/)
      ).toHaveTextContent('عنوان')
      rerender(<BlogEditor initial={null} authors={[]} />)
      expect(
         screen.getByText(
            'برای ایجاد مقاله، ابتدا باید نویسنده‌ای در سامانه وجود داشته باشد.'
         )
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'انتشار' })).toBeDisabled()
   })

   it('shows server conflicts and transport errors without navigating', async () => {
      vi.mocked(globalThis.fetch).mockResolvedValueOnce({
         ok: false,
         json: () => Promise.resolve({ message: 'BLOG_SLUG_TAKEN' }),
      } as Response)
      render(<BlogEditor initial={null} authors={authors} />)
      fillRequired()
      fireEvent.click(screen.getByRole('button', { name: 'انتشار' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'این نشانی قبلاً استفاده شده است.'
      )
      vi.mocked(globalThis.fetch).mockRejectedValueOnce(new Error('offline'))
      fireEvent.click(screen.getByRole('button', { name: 'انتشار' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'ارتباط با سرور برقرار نشد.'
      )
      expect(router.push).not.toHaveBeenCalled()
   })

   it('updates, handles invalid server input, and deletes only after confirmation', async () => {
      vi.mocked(globalThis.fetch)
         .mockResolvedValueOnce({
            ok: false,
            json: () => Promise.resolve({ message: 'INVALID_BLOG' }),
         } as Response)
         .mockResolvedValueOnce({ ok: true } as Response)
         .mockResolvedValueOnce({ ok: false } as Response)
      render(<BlogEditor initial={initial} authors={authors} />)
      expect(screen.getByText('منتشرشده')).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('عنوان مقاله'), {
         target: { value: 'عنوان جدید' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'انتشار' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'اطلاعات مقاله معتبر نیست'
      )
      fireEvent.click(screen.getByRole('button', { name: 'انتشار' }))
      await waitFor(() => {
         expect(router.push).toHaveBeenCalledWith('/admin/blogs')
      })
      fireEvent.click(screen.getByRole('button', { name: 'حذف مقاله' }))
      expect(globalThis.fetch).toHaveBeenCalledTimes(2)
      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveTextContent('مقاله برای همیشه حذف شود؟')
      fireEvent.click(within(dialog).getByRole('button', { name: 'حذف مقاله' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'حذف مقاله انجام نشد.'
      )
   })

   it('keeps deletion cancelled when the operator declines', () => {
      render(<BlogEditor initial={initial} authors={authors} />)
      fireEvent.click(screen.getByRole('button', { name: 'حذف مقاله' }))
      fireEvent.click(
         within(screen.getByRole('dialog')).getByRole('button', {
            name: 'انصراف',
         })
      )
      expect(globalThis.fetch).not.toHaveBeenCalled()
   })
})

describe('blog markdown helpers', () => {
   it('wraps, prefixes and links the selection', () => {
      expect(applyMarkdown('سلام', 0, 4, 'bold').content).toBe('**سلام**')
      expect(applyMarkdown('سلام', 0, 4, 'italic').content).toBe('*سلام*')
      expect(applyMarkdown('تیتر', 0, 0, 'heading').content).toBe('## تیتر')
      expect(applyMarkdown('یک\nدو', 0, 6, 'list').content).toBe('- یک\n- دو')
      expect(applyMarkdown('نقل', 0, 3, 'quote').content).toBe('> نقل')
      const link = applyMarkdown('اینجا', 0, 5, 'link')
      expect(link.content).toBe('[اینجا](https://)')
      expect(link.content.slice(link.selectionStart, link.selectionEnd)).toBe(
         'https://'
      )
   })

   it('counts words and reading time', () => {
      expect(countWords('')).toBe(0)
      expect(countWords('یک دو سه')).toBe(3)
      expect(readingMinutes('')).toBe(0)
      expect(readingMinutes('یک دو سه')).toBe(1)
   })
})
