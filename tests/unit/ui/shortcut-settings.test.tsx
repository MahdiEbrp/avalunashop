import CategorySettingsPage from '@/app/admin/(dashboard)/settings/category-menu/page'
import ShortcutSettingsPage from '@/app/admin/(dashboard)/settings/shortcuts/page'
import { ShortcutSettingsForm } from '@/app/admin/(dashboard)/settings/shortcuts/shortcut-settings-form'
import { defaultContent } from '@/lib/content-schema'
import {
   act,
   fireEvent,
   render,
   screen,
   waitFor,
   within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { prismaMock } from '../support/db'
import { routerMock } from '../support/navigation'

const permission = vi.hoisted<{
   actor: null | { id: string; roles: string[] }
}>(() => ({ actor: { id: 'owner', roles: ['owner'] } }))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/require-permission', () => ({
   adminActor: () => Promise.resolve(permission.actor),
}))
vi.mock('@/lib/require-admin-page', () => ({
   requireAdminPageActor: () =>
      permission.actor === null
         ? Promise.reject(new Error('NEXT_NOT_FOUND'))
         : Promise.resolve(permission.actor),
}))
vi.mock('@/components/admin/shared/settings-layout', () => ({
   SettingsLayout: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
   ),
}))
vi.mock('next/navigation', () => import('../support/navigation'))
vi.mock('next/headers', () => ({
   headers: () => Promise.resolve(new Headers()),
}))
const categories = [
   { id: 'a', title: 'زیورآلات', image: '/category.png', sortOrder: 0 },
   { id: 'b', title: 'کیف', image: null, sortOrder: 1 },
]
const user = () => userEvent.setup({ pointerEventsCheck: 0 })

beforeEach(() => {
   permission.actor = { id: 'owner', roles: ['owner'] }
   routerMock.refresh.mockClear()
})
afterEach(() => {
   vi.unstubAllGlobals()
})

it('renders the unified category editor with home shortcut controls', async () => {
   prismaMock.category.findMany.mockResolvedValue(
      categories.map((category) => ({
         ...category,
         parentId: null,
         isActive: true,
      }))
   )
   prismaMock.appSetting.findUnique.mockImplementation((args: unknown) => {
      const key = (args as { where?: { key?: string } }).where?.key
      return Promise.resolve(
         key === 'storefront-content-v1'
            ? {
                 kind: 'Setting',
                 isActive: true,
                 value: JSON.stringify({
                    revision: 'r',
                    content: defaultContent,
                 }),
              }
            : { kind: 'Setting', isActive: true, value: '[]' }
      )
   })
   render(await CategorySettingsPage())
   expect(
      screen.getByRole('heading', { name: 'دسته‌بندی‌های صفحهٔ اصلی' })
   ).toBeInTheDocument()
   expect(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' })
   ).toHaveValue(0)
})

it('redirects the old shortcuts URL to the unified category settings page', async () => {
   await expect(ShortcutSettingsPage()).rejects.toThrow('NEXT_REDIRECT')
})

it.each([null, { id: 'admin', roles: ['admin'] }])(
   'blocks a direct editor visit without owner permission %#',
   async (actor) => {
      permission.actor = actor
      await expect(ShortcutSettingsPage()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(prismaMock.category.findMany).not.toHaveBeenCalled()
   }
)

it('edits visibility, order and explicit icons, previews changes and saves only overrides', async () => {
   const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json({ saved: true }))
   )
   vi.stubGlobal('fetch', fetchMock)
   render(
      <ShortcutSettingsForm
         categories={categories.map((category) => ({
            ...category,
            image: null,
         }))}
         initialSettings={[]}
      />
   )
   const first = screen.getByRole('group', { name: 'زیورآلات' })
   await user().click(within(first).getByRole('combobox'))
   await user().click(await screen.findByRole('option', { name: 'هدیه' }))
   fireEvent.change(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' }),
      { target: { value: '2' } }
   )
   await user().click(
      within(screen.getByRole('group', { name: 'کیف' })).getByRole('checkbox')
   )
   await user().click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   const preview = screen.getByRole('navigation', {
      name: 'پیش‌نمایش میانبرها',
   })
   expect(
      within(preview).queryByRole('link', { name: 'کیف' })
   ).not.toBeInTheDocument()
   expect(preview.querySelector('.lucide-gift')).toBeInTheDocument()
   expect(preview.querySelector('img')).not.toBeInTheDocument()
   await user().click(screen.getByRole('button', { name: 'ذخیره میانبرها' }))
   expect(await screen.findByRole('status')).toHaveTextContent(
      'تنظیمات ذخیره شد'
   )
   expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/settings/shortcuts',
      expect.objectContaining({
         method: 'PUT',
         body: JSON.stringify([
            { categoryId: 'a', icon: 'gift', visible: true, sortOrder: 2 },
            { categoryId: 'b', icon: null, visible: false, sortOrder: 1 },
         ]),
      })
   )
   expect(routerMock.refresh).toHaveBeenCalled()
})

it('restores inherited defaults only when reset is subsequently saved', async () => {
   const fetchMock = vi.fn(() => Promise.resolve(Response.json({})))
   vi.stubGlobal('fetch', fetchMock)
   render(
      <ShortcutSettingsForm
         categories={categories}
         initialSettings={[
            { categoryId: 'a', icon: 'gift', visible: false, sortOrder: 10 },
         ]}
      />
   )
   await user().click(
      screen.getByRole('button', { name: 'بازگشت به پیش‌فرض (نیازمند ذخیره)' })
   )
   expect(fetchMock).not.toHaveBeenCalled()
   await user().click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user().click(screen.getByRole('button', { name: 'ذخیره میانبرها' }))
   expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ body: '[]' })
   )
})

it('can return an explicit icon to automatic artwork', async () => {
   vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({})))
   )
   render(
      <ShortcutSettingsForm
         categories={categories}
         initialSettings={[
            { categoryId: 'a', icon: 'gift', visible: true, sortOrder: 0 },
         ]}
      />
   )
   await user().click(
      screen.getByRole('combobox', { name: 'آیکون میانبر زیورآلات' })
   )
   await user().click(
      await screen.findByRole('option', {
         name: 'خودکار: تصویر دسته یا حرف اول',
      })
   )
   await user().click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   expect(
      screen
         .getByRole('navigation', { name: 'پیش‌نمایش میانبرها' })
         .querySelector('img')
   ).toBeInTheDocument()
})

it('blocks invalid ordering and explains empty roots', async () => {
   const { unmount } = render(
      <ShortcutSettingsForm categories={categories} initialSettings={[]} />
   )
   fireEvent.change(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' }),
      { target: { value: '-1' } }
   )
   expect(screen.getByRole('alert')).toHaveTextContent('ترتیب باید عدد صحیح')
   /* «ادامه» refuses to advance; jumping via the stepper still cannot save. */
   await user().click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   expect(
      screen.queryByRole('button', { name: 'ذخیره میانبرها' })
   ).not.toBeInTheDocument()
   await user().click(screen.getByRole('button', { name: 'بازبینی و ذخیره' }))
   expect(screen.getByRole('button', { name: 'ذخیره میانبرها' })).toBeDisabled()
   unmount()
   render(<ShortcutSettingsForm categories={[]} initialSettings={[]} />)
   expect(screen.getByText('دسته ریشه فعالی وجود ندارد.')).toBeInTheDocument()
})

it.each(['rejected', 'offline'])(
   'keeps unsaved changes retryable after %s save',
   async (mode) => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            mode === 'offline'
               ? Promise.reject(new Error('offline'))
               : Promise.resolve(Response.json({}, { status: 403 }))
         )
      )
      render(
         <ShortcutSettingsForm categories={categories} initialSettings={[]} />
      )
      fireEvent.change(
         screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' }),
         { target: { value: '2' } }
      )
      await user().click(
         screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
      )
      await user().click(screen.getByRole('button', { name: 'ذخیره میانبرها' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'ذخیره انجام نشد'
      )
      expect(
         screen.getByRole('button', { name: 'ذخیره میانبرها' })
      ).toBeEnabled()
      expect(routerMock.refresh).not.toHaveBeenCalled()
   }
)

it('locks controls until a pending save settles', async () => {
   let resolve!: (response: Response) => void
   vi.stubGlobal(
      'fetch',
      vi.fn(
         () =>
            new Promise<Response>((done) => {
               resolve = done
            })
      )
   )
   render(<ShortcutSettingsForm categories={categories} initialSettings={[]} />)
   fireEvent.change(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' }),
      { target: { value: '2' } }
   )
   await user().click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user().click(screen.getByRole('button', { name: 'ذخیره میانبرها' }))
   expect(screen.getByRole('button', { name: 'در حال ذخیره…' })).toBeDisabled()
   /* Navigation locks too while the save is in flight. */
   expect(screen.getByRole('button', { name: 'بازگشت' })).toBeDisabled()
   await act(() => {
      resolve(Response.json({}))
      return Promise.resolve()
   })
   await waitFor(() => {
      expect(
         screen.getByRole('button', { name: 'ذخیره میانبرها' })
      ).toBeEnabled()
   })
})

it('keeps the saved confirmation while refreshed server props synchronize rows and settings', async () => {
   vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ saved: true })))
   )
   const { rerender } = render(
      <ShortcutSettingsForm categories={categories} initialSettings={[]} />
   )
   fireEvent.change(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' }),
      { target: { value: '2' } }
   )
   await user().click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user().click(screen.getByRole('button', { name: 'ذخیره میانبرها' }))
   expect(await screen.findByRole('status')).toHaveTextContent(
      'تنظیمات ذخیره شد'
   )
   // The real page's router.refresh returns fresh category/settings references.
   const refreshedCategories = [
      ...categories,
      { id: 'c', title: 'دسته تازه', image: null, sortOrder: 2 },
   ]
   rerender(
      <ShortcutSettingsForm
         categories={refreshedCategories}
         initialSettings={[
            { categoryId: 'a', icon: 'gift', visible: false, sortOrder: 7 },
         ]}
      />
   )
   expect(screen.getByRole('status')).toHaveTextContent('تنظیمات ذخیره شد')
   await user().click(screen.getByRole('button', { name: 'بازگشت' }))
   expect(screen.getByRole('group', { name: 'دسته تازه' })).toBeInTheDocument()
   expect(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' })
   ).toHaveValue(7)
   expect(
      within(screen.getByRole('group', { name: 'زیورآلات' })).getByRole(
         'checkbox'
      )
   ).not.toBeChecked()
   // Local editing after reconciliation still works and clears the old result.
   fireEvent.change(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' }),
      { target: { value: '8' } }
   )
   expect(
      screen.getByRole('spinbutton', { name: 'ترتیب میانبر زیورآلات' })
   ).toHaveValue(8)
   expect(screen.queryByRole('status')).not.toBeInTheDocument()
})
