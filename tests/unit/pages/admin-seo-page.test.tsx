import SeoPage from '@/app/admin/(dashboard)/seo/page'
import { render, screen } from '@testing-library/react'

import { signInAsAdmin } from '../support/admin-actor'
import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/navigation', async () => {
   const nav = await import('../support/navigation')
   return {
      ...nav,
      useSearchParams: () => new URLSearchParams(),
   }
})

beforeEach(() => {
   signInAsAdmin()
   prismaMock.product.findMany.mockResolvedValue([
      {
         id: 'p1',
         title: 'جوراب پشمی',
         seoTitle: null,
         seoDescription: null,
         slug: 'wool-sock',
         description: 'توضیح کوتاه',
         images: [],
         keywords: [],
         price: 100_000,
         stock: 5,
         status: 'PUBLISHED',
         brandId: null,
         _count: { categories: 0, attributeValues: 0 },
      },
   ])
   prismaMock.category.findMany.mockResolvedValue([
      {
         id: 'c1',
         title: 'جوراب',
         seoTitle: null,
         seoDescription: null,
         description: null,
         image: null,
         isActive: true,
         _count: { products: 1 },
      },
   ])
   prismaMock.blog.findMany.mockResolvedValue([
      {
         slug: 'sock-guide',
         title: 'راهنمای جوراب',
         description: null,
         image: null,
         content: 'متن کوتاه',
         keywords: [],
         isPublished: true,
      },
   ])
   prismaMock.brand.findMany.mockResolvedValue([
      {
         id: 'b1',
         title: 'آوالونا',
         seoTitle: null,
         seoDescription: null,
         description: null,
         logo: null,
         _count: { products: 1 },
      },
   ])
})

describe('admin seo page clarity', () => {
   it('summarizes in one sentence and links each card to its existing edit page', async () => {
      render(await SeoPage({ searchParams: Promise.resolve({}) }))

      expect(
         screen.getByText(
            /امتیاز سئوی سایت .* از ۱۰۰ است؛ .* صفحه نیازمند توجه داری/
         )
      ).toBeInTheDocument()
      expect(screen.getByText('مهم‌ترین کارها')).toBeInTheDocument()

      /* کل کارت هر مورد به صفحه ویرایش موجود همان مورد می‌رود. */
      const editLinks = screen.getAllByRole('link', {
         name: /رفتن به صفحه ویرایش/,
      })
      const hrefs = editLinks.map((link) => link.getAttribute('href'))
      expect(hrefs).toContain('/admin/products/p1')
      expect(hrefs).toContain('/admin/categories/c1')
      expect(hrefs).toContain('/admin/blogs/sock-guide')
      expect(hrefs).toContain('/admin/brands/b1')
   })

   it('shows the all-good state when nothing needs attention', async () => {
      prismaMock.product.findMany.mockResolvedValue([])
      prismaMock.category.findMany.mockResolvedValue([])
      prismaMock.blog.findMany.mockResolvedValue([])
      prismaMock.brand.findMany.mockResolvedValue([])

      render(await SeoPage({ searchParams: Promise.resolve({}) }))

      expect(
         screen.getAllByText(/همه صفحه‌های منتشرشده سالم‌اند/).length
      ).toBeGreaterThan(0)
   })
})
