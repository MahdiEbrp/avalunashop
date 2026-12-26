import { CategoryIconsForm } from '@/app/admin/(dashboard)/settings/category-menu/category-icons-form'
import { type ContentDocument, defaultContent } from '@/lib/content-schema'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const initial: ContentDocument = {
   revision: 'content-revision',
   content: defaultContent,
}

it('edits category icons from the consolidated category settings page and warns before leaving', async () => {
   const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
         Promise.resolve({
            revision: 'new-content-revision',
            content: {
               ...defaultContent,
               categoryIcons: { 'cat-bag': 'bag' },
            },
         }),
   })
   vi.stubGlobal('fetch', fetchMock)
   render(
      <CategoryIconsForm
         initialDocument={initial}
         categories={[{ id: 'cat-bag', title: 'کیف' }]}
      />
   )

   const user = userEvent.setup()
   await user.click(screen.getByRole('button', { name: 'آیکن کیف' }))
   await user.type(
      await screen.findByPlaceholderText(/جستجوی آیکن/),
      'سبد خرید'
   )
   await user.click(await screen.findByRole('button', { name: 'shopping-bag' }))
   expect(screen.getByText('تغییرات ذخیره‌نشده دارید')).toBeInTheDocument()
   const leaving = new Event('beforeunload', { cancelable: true })
   globalThis.dispatchEvent(leaving)
   expect(leaving.defaultPrevented).toBe(true)

   await user.click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   fireEvent.click(screen.getByRole('button', { name: 'ذخیره آیکن دسته‌ها' }))
   await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
   })
   expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/settings/content',
      expect.objectContaining({
         method: 'PUT',
         body: expect.stringContaining('"cat-bag":"lucide:shopping-bag"'),
      })
   )
   expect(
      await screen.findByText('تغییرات این بخش ذخیره شد.')
   ).toBeInTheDocument()
   await waitFor(() =>
      expect(
         screen.queryByText('تغییرات ذخیره‌نشده دارید')
      ).not.toBeInTheDocument()
   )
})
