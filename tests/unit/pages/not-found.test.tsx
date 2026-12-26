import StoreNotFound from '@/app/(store)/not-found'
import AdminNotFound from '@/app/admin/(dashboard)/not-found'
import RootNotFound from '@/app/not-found'
import { NotFoundContent } from '@/components/layout/not-found-content'
import { StorefrontShell } from '@/components/layout/storefront-shell'
import { render, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/server', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/server')>()
   const { connection } = await import('../support/connection')

   return { ...actual, connection }
})
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})
vi.mock('next/cache', () => import('../support/cache'))

describe('404 recovery card', () => {
   it('offers search and quick links even with an empty catalogue', () => {
      render(<NotFoundContent />)

      expect(
         screen.getByRole('heading', { name: 'این صفحه پیدا نشد' })
      ).toBeInTheDocument()
      expect(screen.getByText('۴۰۴')).toBeInTheDocument()

      /* The search box is a plain GET form onto the shop search, so it
         works before/without JavaScript. */
      const search = screen.getByRole('search')
      expect(search).toHaveAttribute('action', '/products')
      expect(search).toHaveAttribute('method', 'get')
      expect(screen.getByLabelText('جست‌وجوی محصول')).toHaveAttribute(
         'name',
         'q'
      )
      expect(screen.getByRole('button', { name: 'جست‌وجو' })).toHaveAttribute(
         'type',
         'submit'
      )

      expect(screen.getByRole('link', { name: 'خانه' })).toHaveAttribute(
         'href',
         '/'
      )
      expect(screen.getByRole('link', { name: 'همه محصولات' })).toHaveAttribute(
         'href',
         '/products'
      )
      expect(
         screen.getByRole('link', { name: 'مجله آوالونا' })
      ).toHaveAttribute('href', '/blog')
      expect(screen.getByRole('link', { name: 'تماس با ما' })).toHaveAttribute(
         'href',
         '/contact'
      )

      /* No categories and no post: those sections stay out of the way. */
      expect(screen.queryByText('دسته‌بندی‌های محبوب')).not.toBeInTheDocument()
      expect(screen.queryByText('تازه‌ترین مقاله مجله')).not.toBeInTheDocument()
   })

   it('links popular categories and the latest magazine post when present', () => {
      render(
         <NotFoundContent
            extras={{
               categories: [{ id: 'c1', title: 'کیف زنانه' }],
               latestPost: {
                  slug: 'choosing-seasonal-socks',
                  title: 'چطور جوراب مناسب هر فصل انتخاب کنیم؟',
               },
            }}
         />
      )

      expect(screen.getByRole('link', { name: 'کیف زنانه' })).toHaveAttribute(
         'href',
         '/products?category=c1'
      )
      expect(
         screen.getByRole('link', {
            name: /چطور جوراب مناسب هر فصل انتخاب کنیم؟/,
         })
      ).toHaveAttribute('href', '/blog/choosing-seasonal-socks')
   })
})

describe('404 boundaries', () => {
   beforeEach(() => {
      prismaMock.installationState.findUnique.mockResolvedValue({
         completedAt: new Date('2026-01-01T00:00:00.000Z'),
      })
   })

   it('root boundary wraps unmatched URLs in header/nav and footer', async () => {
      /* The boundary returns the async shell element; resolve it the way
         the RSC renderer would before handing it to the DOM. */
      const element = (await RootNotFound()) as ReactElement<{
         children: ReactNode
      }>
      expect(element.type).toBe(StorefrontShell)
      render(await StorefrontShell(element.props))

      expect(screen.getByRole('banner')).toBeInTheDocument()
      expect(screen.getByRole('contentinfo')).toBeInTheDocument()
      expect(screen.getByRole('main')).toHaveAttribute('id', 'storefront-main')
      expect(
         screen.getByRole('heading', { name: 'این صفحه پیدا نشد' })
      ).toBeInTheDocument()
   })

   it('store boundary renders the card only (layout supplies the shell)', async () => {
      render(await StoreNotFound())

      expect(
         screen.getByRole('heading', { name: 'این صفحه پیدا نشد' })
      ).toBeInTheDocument()
      expect(screen.queryByRole('banner')).not.toBeInTheDocument()
      expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument()
   })

   it('admin boundary stays in the panel instead of dropping into the shop', () => {
      render(<AdminNotFound />)

      expect(
         screen.getByRole('heading', { name: 'این بخش پیدا نشد' })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'بازگشت به داشبورد' })
      ).toHaveAttribute('href', '/admin')
      expect(
         screen.getByRole('link', { name: 'مشاهده فروشگاه' })
      ).toHaveAttribute('href', '/')
   })
})
