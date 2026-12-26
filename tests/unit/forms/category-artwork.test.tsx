import { CategoryForm } from '@/app/admin/(dashboard)/categories/[categoryId]/components/category-form'
import { PATCH } from '@/app/api/admin/categories/[categoryId]/route'
import { POST } from '@/app/api/admin/categories/route'
import type { Category } from '@/generated/prisma/client'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ADMIN, json, mockUserReads, prismaMock } from '../api/helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))
vi.mock('next/navigation', async () => ({
   ...(await import('../support/navigation')),
   useParams: () => ({ categoryId: 'c1' }),
}))
vi.mock('@/components/admin/shared/image-upload', () => ({
   // Storage upload behavior is covered by the existing ImageUpload tests.
   // Here its public callbacks feed the real form, permission gate and route.
   default: ({
      value,
      onChange,
      onRemove,
   }: {
      value: string[]
      onChange: (value: string) => void
      onRemove: (value: string) => void
   }) => (
      <div>
         <output aria-label="تصویر انتخاب‌شده">{value.join(',')}</output>
         <button
            type="button"
            onClick={() => {
               onChange('/categories/new.webp')
            }}
         >
            انتخاب تصویر آزمایشی
         </button>
         <button
            type="button"
            onClick={() => {
               onRemove(value[0])
            }}
         >
            حذف تصویر آزمایشی
         </button>
      </div>
   ),
}))

const row: Category = {
   id: 'c1',
   title: 'کفش',
   description: null,
   image: '/categories/old.webp',
   parentId: null,
   sortOrder: 0,
   isActive: true,
   createdAt: new Date('2026-01-01'),
   updatedAt: new Date('2026-01-01'),
}

beforeEach(() => {
   mockUserReads(prismaMock, row)
   prismaMock.category.create.mockImplementation(({ data }: { data: object }) =>
      Promise.resolve({ ...row, ...data })
   )
   prismaMock.category.update.mockImplementation(({ data }: { data: object }) =>
      Promise.resolve({ ...row, ...data })
   )
   vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
         if (typeof init.body !== 'string')
            throw new TypeError('Expected JSON form body')
         const req = json(JSON.parse(init.body), ADMIN)
         return url.endsWith('/c1')
            ? PATCH(req, { params: Promise.resolve({ categoryId: 'c1' }) })
            : POST(req)
      })
   )
})

it('saves a newly selected image through the real create route', async () => {
   const user = userEvent.setup()
   render(<CategoryForm initialData={null} />)
   await user.type(screen.getByPlaceholderText('نام دسته‌بندی'), 'کفش')
   await user.click(screen.getByRole('button', { name: 'ادامه: نمایش' }))
   await user.click(
      screen.getByRole('button', { name: 'انتخاب تصویر آزمایشی' })
   )
   await user.click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user.click(screen.getByRole('button', { name: 'ایجاد دسته‌بندی' }))
   await waitFor(() => {
      expect(prismaMock.category.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            title: 'کفش',
            image: '/categories/new.webp',
         }),
      })
   })
})

it('preserves the existing image while editing another field', async () => {
   const user = userEvent.setup()
   render(<CategoryForm initialData={row} />)
   await user.click(screen.getByRole('button', { name: 'نمایش' }))
   expect(screen.getByLabelText('تصویر انتخاب‌شده')).toHaveTextContent(
      '/categories/old.webp'
   )
   await user.click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
   await waitFor(() => {
      expect(prismaMock.category.update).toHaveBeenCalledWith({
         where: { id: 'c1' },
         data: expect.objectContaining({ image: '/categories/old.webp' }),
      })
   })
})

it.each([
   ['انتخاب تصویر آزمایشی', '/categories/new.webp'],
   ['حذف تصویر آزمایشی', null],
])('persists replacement/removal: %s', async (action, image) => {
   const user = userEvent.setup()
   render(<CategoryForm initialData={row} />)
   await user.click(screen.getByRole('button', { name: 'نمایش' }))
   await user.click(screen.getByRole('button', { name: action }))
   await user.click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
   await waitFor(() => {
      expect(prismaMock.category.update).toHaveBeenCalledWith({
         where: { id: 'c1' },
         data: expect.objectContaining({ image }),
      })
   })
})

it.each([
   'javascript:alert(1)',
   'data:image/svg+xml,<svg/>',
   'https://attacker.test/image.webp',
])('rejects an unsafe URL even when bypassing the form: %s', async (image) => {
   const response = await PATCH(json({ image }, ADMIN), {
      params: Promise.resolve({ categoryId: 'c1' }),
   })
   expect(response.status).toBe(400)
   expect(prismaMock.category.update).not.toHaveBeenCalled()
})

it('can cancel category deletion without dropping its image', async () => {
   const user = userEvent.setup()
   render(<CategoryForm initialData={row} />)
   await user.click(screen.getByRole('button', { name: 'حذف' }))
   await user.click(screen.getByRole('button', { name: 'انصراف' }))
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
   await user.click(screen.getByRole('button', { name: 'نمایش' }))
   expect(screen.getByLabelText('تصویر انتخاب‌شده')).toHaveTextContent(
      '/categories/old.webp'
   )
   expect(prismaMock.category.delete).not.toHaveBeenCalled()
})
