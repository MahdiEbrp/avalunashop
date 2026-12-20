import { BlogEditor } from '@/app/admin/(dashboard)/blogs/blog-editor'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/components/admin/shared/media-field', () => ({
   MediaField: ({ onChange }: { onChange: (url: string) => void }) => (
      <button type="button" onClick={() => { onChange('/uploads/new.webp'); }}>
         انتخاب تصویر جلد
      </button>
   ),
}))

const authors = [{ id: 'a1', name: 'نویسنده', email: 'author@example.test' }]
function editorForm() {
   const form = screen
      .getByRole('button', { name: 'ذخیرهٔ مقاله' })
      .closest('form')
   if (!form) throw new Error('Blog editor form was not rendered')
   return form
}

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

beforeEach(() => {
   vi.clearAllMocks()
   globalThis.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
})

describe('admin blog editor', () => {
   it('creates a scheduled article with normalized slug and array fields', async () => {
      render(<BlogEditor initial={null} authors={authors} />)
      fireEvent.change(screen.getByLabelText('عنوان مقاله'), {
         target: { value: 'راهنمای جدید' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'انتخاب تصویر جلد' }))
      fireEvent.change(screen.getByLabelText('خلاصه'), {
         target: { value: 'خلاصه' },
      })
      fireEvent.change(screen.getByLabelText('متن مقاله (MDX امن)'), {
         target: { value: '# مقاله' },
      })
      fireEvent.change(
         screen.getByLabelText('دسته‌بندی‌ها (هر مورد در یک خط)'),
         { target: { value: 'راهنما\nخرید' } }
      )
      fireEvent.change(
         screen.getByLabelText('کلیدواژه‌ها (هر مورد در یک خط)'),
         { target: { value: 'راهنما\nفروشگاه' } }
      )
      fireEvent.change(screen.getByLabelText(/زمان انتشار/), {
         target: { value: '2030-01-01T10:00' },
      })
      fireEvent.submit(editorForm())
      await waitFor(() => {
         expect(globalThis.fetch).toHaveBeenCalledOnce()
      })
      const call = vi.mocked(globalThis.fetch).mock.calls.at(0)
      if (!call) throw new Error('Expected a blog creation request')
      const [url, options] = call
      expect(url).toBe('/api/admin/blogs')
      if (typeof options?.body !== 'string')
         throw new Error('Expected JSON request body')
      expect(JSON.parse(options.body)).toMatchObject({
         slug: 'راهنمای-جدید',
         image: '/uploads/new.webp',
         categories: ['راهنما', 'خرید'],
         keywords: ['راهنما', 'فروشگاه'],
         isPublished: false,
         publishedAt: '2030-01-01T10:00:00.000Z',
      })
      expect(router.push).toHaveBeenCalledWith('/admin/blogs')
   })

   it('shows server conflicts and transport errors without navigating', async () => {
      vi.mocked(globalThis.fetch).mockResolvedValueOnce({
         ok: false,
         json: () => Promise.resolve({ message: 'BLOG_SLUG_TAKEN' }),
      } as Response)
      render(<BlogEditor initial={null} authors={authors} />)
      fireEvent.change(screen.getByLabelText('عنوان مقاله'), {
         target: { value: 'راهنما' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'انتخاب تصویر جلد' }))
      fireEvent.change(screen.getByLabelText('خلاصه'), {
         target: { value: 'خلاصه' },
      })
      fireEvent.change(screen.getByLabelText('متن مقاله (MDX امن)'), {
         target: { value: '# متن' },
      })
      fireEvent.submit(editorForm())
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'این نشانی قبلاً استفاده شده است.'
      )
      vi.mocked(globalThis.fetch).mockRejectedValueOnce(new Error('offline'))
      fireEvent.submit(editorForm())
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'ارتباط با سرور برقرار نشد.'
      )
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
      fireEvent.change(screen.getByLabelText('عنوان مقاله'), {
         target: { value: 'عنوان جدید' },
      })
      fireEvent.submit(editorForm())
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'اطلاعات مقاله معتبر نیست'
      )
      fireEvent.click(screen.getByRole('button', { name: 'ذخیرهٔ مقاله' }))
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

   it('keeps deletion cancelled when the operator declines and disables create without authors', () => {
      const { rerender } = render(
         <BlogEditor initial={initial} authors={authors} />
      )
      fireEvent.click(screen.getByRole('button', { name: 'حذف مقاله' }))
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'انصراف' }))
      expect(globalThis.fetch).not.toHaveBeenCalled()
      rerender(<BlogEditor initial={null} authors={[]} />)
      expect(screen.getByRole('button', { name: 'ذخیرهٔ مقاله' })).toBeDisabled()
      expect(
         screen.getByText(
            'برای ایجاد مقاله، ابتدا باید نویسنده‌ای در سامانه وجود داشته باشد.'
         )
      ).toBeInTheDocument()
   })
})
