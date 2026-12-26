import { CategoryMenuForm } from '@/app/admin/(dashboard)/settings/category-menu/menu-form'
import CategoryMenuPage from '@/app/admin/(dashboard)/settings/category-menu/page'
import * as categoryTree from '@/lib/category-tree'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { prismaMock } from '../support/db'
import { routerMock } from '../support/navigation'

const access = vi.hoisted<{ actor: null | { id: string; roles: string[] } }>(
   () => ({ actor: { id: 'owner', roles: ['owner'] } })
)
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/require-permission', () => ({
   adminActor: () => Promise.resolve(access.actor),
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
   { id: 'a', title: 'الکترونیک', sortOrder: 0 },
   { id: 'b', title: 'موبایل', sortOrder: 1 },
]
beforeEach(() => {
   access.actor = { id: 'owner', roles: ['owner'] }
})
afterEach(() => vi.unstubAllGlobals())

it('saves only overrides, keeps confirmation after server refresh, and resets only on save', async () => {
   const user = userEvent.setup({ pointerEventsCheck: 0 })
   const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json({ saved: true }))
   )
   vi.stubGlobal('fetch', fetchMock)
   const view = render(
      <CategoryMenuForm categories={categories} initialSettings={[]} />
   )
   await user.click(
      within(screen.getByRole('group', { name: 'موبایل' })).getByRole(
         'checkbox'
      )
   )
   fireEvent.change(
      within(screen.getByRole('group', { name: 'الکترونیک' })).getByRole(
         'spinbutton'
      ),
      { target: { value: '5' } }
   )
   await user.click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user.click(screen.getByRole('button', { name: 'ذخیره منو' }))
   expect(await screen.findByRole('status')).toHaveTextContent(
      'تنظیمات منو ذخیره شد.'
   )
   expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/settings/category-menu',
      expect.objectContaining({
         body: JSON.stringify([
            { categoryId: 'a', showInMenu: true, sortOrder: 5 },
            { categoryId: 'b', showInMenu: false, sortOrder: 1 },
         ]),
      })
   )
   expect(routerMock.refresh).toHaveBeenCalled()
   view.rerender(
      <CategoryMenuForm
         categories={[...categories]}
         initialSettings={[
            { categoryId: 'b', showInMenu: false, sortOrder: 1 },
         ]}
      />
   )
   expect(screen.getByRole('status')).toBeInTheDocument()
   await user.click(screen.getByRole('button', { name: /بازگشت به پیش‌فرض/ }))
   expect(fetchMock).toHaveBeenCalledTimes(1)
   await user.click(screen.getByRole('button', { name: 'ذخیره منو' }))
   expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/admin/settings/category-menu',
      expect.objectContaining({ body: '[]' })
   )
})

it('shows save failures and permits retry', async () => {
   vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline')))
   )
   render(<CategoryMenuForm categories={categories} initialSettings={[]} />)
   fireEvent.change(
      within(screen.getByRole('group', { name: 'الکترونیک' })).getByRole(
         'spinbutton'
      ),
      { target: { value: '2' } }
   )
   await userEvent
      .setup({ pointerEventsCheck: 0 })
      .click(screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' }))
   fireEvent.click(screen.getByRole('button', { name: 'ذخیره منو' }))
   expect(await screen.findByRole('alert')).toHaveTextContent('ذخیره ناموفق')
   expect(screen.getByRole('button', { name: 'ذخیره منو' })).toBeEnabled()
})

it('loads full category paths for the owner and denies non-owners', async () => {
   prismaMock.category.findMany.mockResolvedValue([
      { ...categories[0], parentId: null },
      { ...categories[1], parentId: 'a' },
   ])
   render(await CategoryMenuPage())
   expect(
      screen.getByRole('group', { name: 'الکترونیک / موبایل' })
   ).toBeInTheDocument()
   access.actor = { id: 'staff', roles: ['admin'] }
   await expect(CategoryMenuPage()).rejects.toThrow()
})

it('handles HTTP rejections and reconciles newly added categories without losing edits', async () => {
   vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 400 })))
   )
   const view = render(
      <CategoryMenuForm categories={categories} initialSettings={[]} />
   )
   view.rerender(
      <CategoryMenuForm
         categories={[
            ...categories,
            { id: 'c', title: 'سامسونگ', sortOrder: 2 },
         ]}
         initialSettings={[]}
      />
   )
   expect(screen.getByRole('group', { name: 'سامسونگ' })).toBeInTheDocument()
   fireEvent.change(
      within(screen.getByRole('group', { name: 'الکترونیک' })).getByRole(
         'spinbutton'
      ),
      { target: { value: '3' } }
   )
   await userEvent
      .setup({ pointerEventsCheck: 0 })
      .click(screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' }))
   fireEvent.click(screen.getByRole('button', { name: 'ذخیره منو' }))
   expect(await screen.findByRole('alert')).toBeInTheDocument()
})

it('rejects anonymous editor access and shows an explicit size limit instead of truncating', async () => {
   access.actor = null
   await expect(CategoryMenuPage()).rejects.toThrow()
   access.actor = { id: 'owner', roles: ['owner'] }
   prismaMock.category.findMany.mockResolvedValue(
      Array.from({ length: 501 }, (_, index) => ({
         id: `c${index}`,
         title: `دسته ${index}`,
         parentId: null,
         sortOrder: index,
      }))
   )
   render(await CategoryMenuPage())
   expect(screen.getByRole('alert')).toHaveTextContent('۵۰۰')
   expect(
      screen.queryByRole('button', { name: 'ذخیره منو' })
   ).not.toBeInTheDocument()
})

it('uses the category label when no breadcrumb path is available', async () => {
   const pathSpy = vi
      .spyOn(categoryTree, 'buildCategoryPaths')
      .mockReturnValue(new Map())
   prismaMock.category.findMany.mockResolvedValue([
      { ...categories[0], parentId: null },
   ])
   render(await CategoryMenuPage())
   expect(screen.getByRole('group', { name: 'الکترونیک' })).toBeInTheDocument()
   pathSpy.mockRestore()
})
