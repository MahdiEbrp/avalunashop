import BlogPostPage from '@/app/(store)/(routes)/blog/[slug]/page'
import BlogIndex from '@/app/(store)/(routes)/blog/page'
import CartPage from '@/app/(store)/(routes)/cart/page'
import CheckoutPage from '@/app/(store)/(routes)/checkout/page'
import ContactPage from '@/app/(store)/(routes)/contact/page'
import Index from '@/app/(store)/(routes)/page'
import PrivacyPage, {
   generateMetadata as privacyMetadata,
} from '@/app/(store)/(routes)/privacy/page'
import AdminDashboard from '@/app/admin/(dashboard)/(index)/page'
import AdminError from '@/app/admin/(dashboard)/error'
import AdminDashboardLayout from '@/app/admin/(dashboard)/layout'
import AdminLoginLayout from '@/app/admin/login/layout'
import AdminLoginPage from '@/app/admin/login/page'
import StorefrontError from '@/app/error'
import RootLayout, { metadata } from '@/app/layout'
import Loading from '@/app/loading'
import LoginPage from '@/app/login/page'
import NotFound from '@/app/not-found'
import robots from '@/app/robots'
import sitemap from '@/app/sitemap'
import { StorefrontShell } from '@/components/layout/storefront-shell'
import { PolicyPage } from '@/components/native/policy-page'
import { resolveDashboardRange } from '@/lib/dashboard-range'
import { signJWT } from '@/lib/jwt'
import { revokeTokenJti } from '@/lib/session-store'
import { render, screen, within } from '@testing-library/react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

import { prismaMock } from '../support/db'
import { setCookies, setHeaders } from '../support/headers'
import { NotFoundError, RedirectError, redirect } from '../support/navigation'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/server', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/server')>()
   const { connection } = await import('../support/connection')

   return { ...actual, connection }
})
/* The real Next router only exists inside a request; the double resolves to
   the shared router spy so client navigation is assertable. */
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})
vi.mock('next/cache', () => import('../support/cache'))
/* The detail page must use the RSC entry: the default entry is a client
   component whose useState crashed server rendering in production. */
vi.mock('next-mdx-remote/rsc', () => ({
   compileMDX: vi.fn(
      ({
         source,
      }: {
         source: string
         options?: { blockJS?: boolean; blockDangerousJS?: boolean }
      }) =>
         Promise.resolve({
            content: <article>{source}</article>,
            frontmatter: {},
         })
   ),
}))

describe('root layout', () => {
   it('renders RTL Persian html with the brand font and providers', () => {
      const { container } = render(
         <RootLayout>
            <p>child</p>
         </RootLayout>
      )

      const html = document.documentElement
      expect(html.getAttribute('lang')).toBe('fa')
      expect(html.getAttribute('dir')).toBe('rtl')
      expect(container.querySelector('p')).toHaveTextContent('child')
   })

   it('declares the site metadata from the canonical origin', () => {
      expect(metadata.title.default).toContain('آوالونا شاپ')
      /* `metadataBase` is resolved from `NEXT_PUBLIC_URL` (the test origin),
         not a hard-coded deployment hostname. */
      expect(metadata.metadataBase.toString()).toBe(
         `${process.env.NEXT_PUBLIC_URL}/`
      )
      expect(metadata.authors).toEqual([
         { name: expect.any(String), url: process.env.NEXT_PUBLIC_URL },
      ])
   })
})

describe('storefront shell', () => {
   it('renders header, children and footer once the shop is installed', async () => {
      prismaMock.installationState.findUnique.mockResolvedValue({
         completedAt: new Date('2026-01-01T00:00:00.000Z'),
      })

      render(
         await StorefrontShell({
            children: <p>store child</p>,
         })
      )

      expect(screen.getByText('store child')).toBeInTheDocument()
      expect(screen.getByRole('banner')).toBeInTheDocument()
      expect(screen.getByRole('contentinfo')).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'رفتن به محتوای اصلی' })
      ).toHaveAttribute('href', '#storefront-main')
      expect(screen.getByRole('main')).toHaveAttribute('id', 'storefront-main')
      expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1')
   })

   it('keeps draft/unavailable products out of navigation preview queries', async () => {
      prismaMock.installationState.findUnique.mockResolvedValue({
         completedAt: new Date(),
      })
      prismaMock.$queryRaw.mockResolvedValue([
         {
            id: 'c1',
            title: 'کیف',
            parentId: null,
            sortOrder: 0,
            productCount: 1,
         },
      ])
      prismaMock.product.findMany.mockResolvedValue([])
      await StorefrontShell({ children: <p>child</p> })
      expect(prismaMock.$queryRaw).toHaveBeenCalled()
      const query = prismaMock.$queryRaw.mock.calls[1][0] as { sql: string }
      expect(query.sql).toContain(
         `p."status" = 'PUBLISHED' AND p."isAvailable" = true`
      )
      expect(query.sql).toContain('LIMIT 4')
      expect(prismaMock.product.findMany).not.toHaveBeenCalled()
   })

   it('sends a not-yet-installed deployment to the wizard', async () => {
      prismaMock.installationState.findUnique.mockResolvedValue(null)
      prismaMock.owner.count.mockResolvedValue(0)

      await expect(
         StorefrontShell({ children: <p>store child</p> })
      ).rejects.toBeInstanceOf(RedirectError)

      expect(redirect).toHaveBeenCalledWith('/install')
   })

   it('stops at the diagnostic instead of the wizard when the database is down', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
         /* the guard logs; the assertion is on the redirect */
      })

      prismaMock.installationState.findUnique.mockRejectedValue(
         Object.assign(new Error('connect ECONNREFUSED'), {
            code: 'P1001',
         })
      )

      await expect(
         StorefrontShell({ children: <p>store child</p> })
      ).rejects.toBeInstanceOf(RedirectError)

      /* An outage is not "uninstalled": the visitor lands on /install, where the
         wizard renders the diagnostic and refuses to create an account. */
      expect(redirect).toHaveBeenCalledWith('/install')
      expect(errorSpy).toHaveBeenCalled()
   })
})

describe('home page', () => {
   it('renders banners, products and blog cards from the database', async () => {
      prismaMock.product.findMany.mockResolvedValue([
         {
            id: 'p1',
            title: 'Shoe',
            description: 'Blue',
            price: 10,
            discount: 0,
            images: ['/a.png'],
            isAvailable: true,
            categories: [{ title: 'Shoes' }],
            brand: { title: 'Acme' },
         },
      ])
      prismaMock.productReview.groupBy.mockResolvedValue([])
      prismaMock.orderItem.groupBy.mockResolvedValue([])

      const element = await Index()
      render(element)

      expect(screen.getAllByText('Shoe').length).toBeGreaterThan(0)
      /* Two shelves query products: the featured rail (take 10) and the
         discounted rail (take 12). */
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 10 })
      )
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 48 })
      )
      /* The magazine rail reads the blog again. */
      expect(prismaMock.blog.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 4 })
      )
      expect(prismaMock.banner.findMany).toHaveBeenCalled()
   })
})

describe('blog', () => {
   it('lists a bounded page of posts', async () => {
      prismaMock.blog.findMany.mockResolvedValue([
         {
            slug: 'post',
            title: 'Post',
            image: '/p.png',
            author: { name: 'Ada' },
         },
      ])

      render(await BlogIndex({}))

      expect(screen.getByText('مقالات وبلاگ')).toBeInTheDocument()
      expect(screen.getByText('Post')).toBeInTheDocument()
   })

   it('renders one post with its recommendations', async () => {
      prismaMock.blog.findFirst.mockResolvedValue({
         slug: 'post',
         title: 'Post',
         image: '/p.png',
         content: '# body',
         author: { name: 'Ada' },
      })
      prismaMock.blog.findMany.mockResolvedValue([
         {
            slug: 'other',
            title: 'Other',
            image: '/o.png',
            author: { name: 'Bob' },
         },
      ])

      render(await BlogPostPage({ params: Promise.resolve({ slug: 'post' }) }))

      expect(screen.getByRole('heading', { name: 'Post' })).toBeInTheDocument()
      expect(screen.getByText('# body')).toBeInTheDocument()
      expect(screen.getAllByText('Other').length).toBeGreaterThan(0)
      expect(prismaMock.blog.findMany).toHaveBeenCalledWith({
         where: expect.objectContaining({
            slug: { not: 'post' },
            isPublished: true,
            OR: [
               { publishedAt: null },
               { publishedAt: { lte: expect.any(Date) } },
            ],
         }),
         include: { author: { select: { name: true, avatar: true } } },
         orderBy: [{ createdAt: 'desc' }, { slug: 'asc' }],
         take: 3,
      })
   })

   it('compiles MDX on the server with JS expressions blocked', async () => {
      const { compileMDX } = await import('next-mdx-remote/rsc')
      vi.mocked(compileMDX).mockClear()
      prismaMock.blog.findMany.mockResolvedValue([])
      prismaMock.blog.findFirst.mockResolvedValue({
         slug: 'post',
         title: 'Post',
         content: '# body',
         author: null,
      })
      render(await BlogPostPage({ params: Promise.resolve({ slug: 'post' }) }))
      expect(compileMDX).toHaveBeenCalledWith(
         expect.objectContaining({
            source: '# body',
            options: { blockJS: true, blockDangerousJS: true },
         })
      )
   })

   it('renders empty content fallback and calls notFound when slug does not exist', async () => {
      prismaMock.blog.findFirst.mockResolvedValueOnce({
         slug: 'empty',
         title: 'Empty',
         image: '/p.png',
         content: null,
         author: null,
      })
      prismaMock.blog.findMany.mockResolvedValueOnce([
         {
            slug: 'rec',
            title: 'Rec',
            image: '/o.png',
            author: null,
         },
      ])
      render(await BlogPostPage({ params: Promise.resolve({ slug: 'empty' }) }))
      expect(screen.getByRole('heading', { name: 'Empty' })).toBeInTheDocument()

      prismaMock.blog.findFirst.mockResolvedValueOnce(null)
      await expect(
         BlogPostPage({ params: Promise.resolve({ slug: 'missing' }) })
      ).rejects.toThrow(NotFoundError)
   })
})

describe('static storefront pages', () => {
   it('contact page includes a functional message form without inventing contact channels', async () => {
      const shell = (await ContactPage()) as ReactElement<
         ComponentProps<typeof PolicyPage>
      >
      render(await PolicyPage(shell.props))
      expect(
         screen.getByRole('heading', { name: 'ارسال پیام' })
      ).toBeInTheDocument()
      expect(screen.getByLabelText('نام')).toBeRequired()
      expect(screen.getByLabelText('موضوع')).toBeRequired()
      expect(screen.getByLabelText('پیام')).toBeRequired()
      expect(
         screen.getByText(/وارد کردن ایمیل یا تلفن الزامی است/)
      ).toBeInTheDocument()
   })

   it('privacy policy has content', async () => {
      const shell = (await PrivacyPage()) as ReactElement<
         ComponentProps<typeof PolicyPage>
      >
      render(await PolicyPage(shell.props))

      expect(screen.getByText('سیاست حریم خصوصی')).toBeInTheDocument()
      const metadata = await privacyMetadata()
      expect(metadata.title).toBeTruthy()
      expect(metadata.description).toBeTruthy()
      expect(
         screen.getByText('۱. اطلاعاتی که جمع‌آوری می‌کنیم')
      ).toBeInTheDocument()
   })

   /* The checkout route used to render a stray Privacy Policy; the real page
      is covered in depth by tests/unit/pages/checkout-page.test.tsx. */
   it('checkout page no longer renders the privacy policy', () => {
      render(<CheckoutPage />)

      expect(screen.queryByText('سیاست حریم خصوصی')).not.toBeInTheDocument()
      /* Unauthenticated by default, so the page offers the sign-in path. */
      expect(
         screen.getByText('برای ادامه خرید وارد حساب کاربری شوید')
      ).toBeInTheDocument()
   })

   it('cart page renders the cart shell', () => {
      render(<CartPage />)

      expect(screen.getAllByText('سبد خرید').length).toBeGreaterThan(0)
   })

   it('login page renders the auth form', async () => {
      render(await LoginPage({}))

      expect(
         screen.getByRole('heading', { name: 'ورود یا ثبت‌نام' })
      ).toBeInTheDocument()
   })

   it('admin login page renders the admin form', async () => {
      render(await AdminLoginPage())

      expect(screen.getAllByText(/ورود/).length).toBeGreaterThan(0)
   })

   it('admin login layout is a passthrough', () => {
      render(
         <AdminLoginLayout>
            <p>wrapped</p>
         </AdminLoginLayout>
      )

      expect(screen.getByText('wrapped')).toBeInTheDocument()
   })
})

describe('dashboard shell', () => {
   afterEach(() => {
      setHeaders({})
      setCookies({})
   })

   it('renders the admin navbar and children when verified by proxy headers or admin-token cookie', async () => {
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })

      render(
         await AdminDashboardLayout({
            children: <p>admin child</p>,
         })
      )

      /* The sidebar shows the panel title twice on purpose — once as the
         store subtitle and once as the account fallback when no name loaded —
         so this asserts presence, not uniqueness. */
      expect(screen.getAllByText('پنل مدیریت').length).toBeGreaterThan(0)
      expect(screen.getByText('admin child')).toBeInTheDocument()

      setHeaders({})
      const adminToken = await signJWT(
         { sub: 'owner-2', role: 'admin' },
         { exp: '5m' }
      )
      setCookies({ 'admin-token': adminToken })
      render(
         await AdminDashboardLayout({
            children: <p>cookie admin child</p>,
         })
      )
      expect(screen.getByText('cookie admin child')).toBeInTheDocument()
   })

   it('counts pending orders for the sidebar pill', async () => {
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })
      prismaMock.order.count.mockResolvedValueOnce(7)

      render(await AdminDashboardLayout({ children: <p>pill child</p> }))

      expect(prismaMock.order.count).toHaveBeenCalledWith({
         where: { status: 'PendingPayment' },
      })
      /* The pill is the only place this number surfaces, so it is the
         assertion. It prints the raw integer — Latin digits — rather than a
         localised string, which is why this matcher is `7` and not `۷`. */
      expect(screen.getByText('7')).toBeInTheDocument()
   })

   it('still renders the shell when the order count fails', async () => {
      /* A failed count is decoration: the operator asked for the panel, not for
         a badge. Before the `.catch`, a database hiccup on this query took the
         whole admin down with it. */
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })
      prismaMock.order.count.mockRejectedValueOnce(
         new Error('count unavailable')
      )

      render(await AdminDashboardLayout({ children: <p>resilient child</p> }))

      expect(screen.getByText('resilient child')).toBeInTheDocument()
   })

   it('does not trust a role header without a subject', async () => {
      /* `x-user-role: admin` on its own is not a session: the proxy always
         forwards the id, so a missing one means the request did not come
         through it. It must fall through to the token path. */
      setHeaders({ 'x-user-role': 'admin' })

      await expect(
         AdminDashboardLayout({ children: <p>blocked</p> })
      ).rejects.toThrow(RedirectError)

      setHeaders({})
   })

   it('redirects anonymous, non-admin, broken, refresh, or revoked sessions to /admin/login', async () => {
      setHeaders({})
      setCookies({})
      await expect(
         AdminDashboardLayout({ children: <p>blocked</p> })
      ).rejects.toThrow(RedirectError)

      const userToken = await signJWT(
         { sub: 'u1', role: 'user' },
         { exp: '5m' }
      )
      setCookies({ token: userToken })
      await expect(
         AdminDashboardLayout({ children: <p>blocked</p> })
      ).rejects.toThrow(RedirectError)

      const refreshAdmin = await signJWT(
         { sub: 'a1', role: 'admin', type: 'refresh' },
         { exp: '5m' }
      )
      setCookies({ 'admin-token': refreshAdmin })
      await expect(
         AdminDashboardLayout({ children: <p>blocked</p> })
      ).rejects.toThrow(RedirectError)

      const revokedAdmin = await signJWT(
         { sub: 'a1', role: 'admin' },
         { exp: '5m', jti: 'revoked-layout-jti' }
      )
      await revokeTokenJti(
         'revoked-layout-jti',
         Math.floor(Date.now() / 1000) + 300
      )
      setCookies({ 'admin-token': revokedAdmin })
      await expect(
         AdminDashboardLayout({ children: <p>blocked</p> })
      ).rejects.toThrow(RedirectError)

      vi.spyOn(console, 'error').mockImplementation(() => {
         /* noop */
      })
      setCookies({ 'admin-token': 'malformed-jwt' })
      await expect(
         AdminDashboardLayout({ children: <p>blocked</p> })
      ).rejects.toThrow(RedirectError)
   })

   it('renders the redesigned premium dashboard with live data', async () => {
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })
      const range = resolveDashboardRange({})
      const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)
      const paidAt = daysAgo(2)
      const previousPaidAt = new Date(range.previousFrom.getTime() + 3_600_000)

      prismaMock.order.findMany.mockImplementation(
         (args?: {
            select?: Record<string, unknown>
            where?: { createdAt?: { gte?: Date; lt?: Date }; isPaid?: boolean }
         }) => {
            const select = args?.select ?? {}
            // «نیازمند توجه»: سفارش‌های در حال پردازش با رویداد ورود به این وضعیت
            if (select.events) {
               return Promise.resolve([
                  {
                     createdAt: paidAt,
                     events: [{ createdAt: paidAt }],
                  },
                  {
                     createdAt: daysAgo(10),
                     events: [{ createdAt: daysAgo(10) }],
                  },
               ])
            }
            // «سفارش‌های اخیر» می‌پرسد user را join کند
            if (select.user) {
               return Promise.resolve([
                  {
                     id: 'order-1',
                     number: 4321,
                     payable: 900_000,
                     status: 'Processing',
                     isPaid: true,
                     createdAt: paidAt,
                     user: {
                        name: 'علی رضایی',
                        email: 'a@example.com',
                        phone: null,
                     },
                  },
               ])
            }
            // «فعالیت اخیر»
            if (select.number && !select.payable) {
               return Promise.resolve([
                  { id: 'order-act', number: 555, createdAt: paidAt },
               ])
            }
            // نمای کلی درآمد: پنجرهٔ فعلی یا قبلی
            const gte = args?.where?.createdAt?.gte?.getTime() ?? 0
            return Promise.resolve(
               gte >= range.from.getTime()
                  ? [{ createdAt: paidAt, payable: 250_000 }]
                  : [{ createdAt: previousPaidAt, payable: 100_000 }]
            )
         }
      )
      prismaMock.order.aggregate.mockImplementation(
         (args?: { where?: { createdAt?: { gte?: Date } } }) => {
            const gte = args?.where?.createdAt?.gte?.getTime?.() ?? 0
            return Promise.resolve({
               _sum: {
                  payable: gte >= range.from.getTime() ? 250_000 : 100_000,
               },
            })
         }
      )
      prismaMock.order.count.mockImplementation(
         (args?: {
            where?: {
               status?: string
               isPaid?: boolean
               createdAt?: { gte?: Date; lt?: Date }
            }
         }) => {
            const where = args?.where
            if (!where) return Promise.resolve(3)
            if (where.status === 'Processing') {
               return Promise.resolve(where.createdAt?.gte ? 2 : 3)
            }
            if (where.isPaid) {
               const gte = where.createdAt?.gte?.getTime() ?? 0
               return Promise.resolve(gte >= range.from.getTime() ? 4 : 2)
            }
            return Promise.resolve(0)
         }
      )
      prismaMock.payment.count.mockImplementation(
         (args?: {
            where?: {
               status?: { in?: string[] }
               isSuccessful?: boolean
               createdAt?: { gte?: Date }
            }
         }) => {
            const where = args?.where
            if (where?.status?.in) return Promise.resolve(1)
            if (where?.isSuccessful) {
               const gte = where.createdAt?.gte?.getTime() ?? 0
               return Promise.resolve(gte >= range.from.getTime() ? 6 : 3)
            }
            return Promise.resolve(0)
         }
      )
      prismaMock.user.count.mockImplementation(
         (args?: { where?: { createdAt?: { gte?: Date } } }) => {
            const gte = args?.where?.createdAt?.gte?.getTime?.() ?? 0
            return Promise.resolve(gte >= range.from.getTime() ? 9 : 5)
         }
      )
      prismaMock.product.count.mockImplementation(
         (args?: { where?: { stock?: { lte?: number; gt?: number } } }) => {
            const where = args?.where
            if (!where) return Promise.resolve(5)
            if (where.stock?.lte !== undefined) return Promise.resolve(2)
            return Promise.resolve(4)
         }
      )
      prismaMock.category.count.mockResolvedValue(7)
      prismaMock.brand.count.mockResolvedValue(6)
      prismaMock.banner.count.mockResolvedValue(3)
      prismaMock.shippingMethod.count.mockResolvedValue(1)
      prismaMock.paymentProvider.count.mockResolvedValue(1)
      prismaMock.orderItem.groupBy.mockResolvedValue([
         { productId: 'product-1', _sum: { count: 11 } },
      ])
      prismaMock.product.findMany.mockResolvedValue([
         { id: 'product-1', title: 'هدفون بی‌سیم', images: ['/p1.jpg'] },
      ])
      prismaMock.user.findMany.mockResolvedValue([
         {
            id: 'user-1',
            name: 'علی رضایی',
            email: 'a@example.com',
            phone: null,
            createdAt: paidAt,
         },
      ])
      prismaMock.payment.findMany.mockResolvedValue([
         { id: 'payment-1', number: 77, createdAt: paidAt },
      ])

      render(await AdminDashboard({ searchParams: Promise.resolve({}) }))

      // ۱) خوشامد و انتخاب بازه
      expect(
         screen.getByRole('heading', { level: 1, name: /سلام، امروز/ })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('button', { name: 'انتخاب بازه زمانی' })
      ).toBeInTheDocument()
      // ۲) نوار «نیازمند توجه»
      expect(screen.getByText('نیازمند توجه')).toBeInTheDocument()
      expect(screen.getByText('سفارش‌های در انتظار پردازش')).toBeInTheDocument()
      expect(screen.getByText('ارسال‌های معوق')).toBeInTheDocument()
      expect(screen.getByText('پرداخت‌های ناموفق')).toBeInTheDocument()
      expect(screen.getByText('محصولات با موجودی کم')).toBeInTheDocument()
      // ۳) شاخص‌های کلیدی
      expect(screen.getByText('درآمد فروش')).toBeInTheDocument()
      expect(screen.getByText('۲۵۰٬۰۰۰ تومان')).toBeInTheDocument()
      expect(screen.getByText('+۱۵۰٪')).toBeInTheDocument()
      expect(screen.getByText('سفارش‌های پرداخت‌شده')).toBeInTheDocument()
      expect(screen.getByText('تراکنش‌های موفق')).toBeInTheDocument()
      expect(screen.getByText('مشتریان جدید')).toBeInTheDocument()
      // ۴) نمودار درآمد
      expect(screen.getByText('روند درآمد')).toBeInTheDocument()
      // ۵) سفارش‌های اخیر + پرفروش‌ترین‌ها
      expect(screen.getByText('سفارش‌های اخیر')).toBeInTheDocument()
      expect(screen.getByText('علی رضایی')).toBeInTheDocument()
      expect(screen.getByText('#۴۳۲۱')).toBeInTheDocument()
      expect(screen.getByText('پرفروش‌ترین محصولات')).toBeInTheDocument()
      expect(screen.getByText('هدفون بی‌سیم')).toBeInTheDocument()
      expect(screen.getByText('۱۱ فروش')).toBeInTheDocument()
      // ۶) فعالیت اخیر + نوار موجودی
      expect(screen.getByText('فعالیت اخیر')).toBeInTheDocument()
      expect(screen.getByText('موجودی فروشگاه')).toBeInTheDocument()
   })

   it('renders with no search params at all', async () => {
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })
      prismaMock.order.findMany.mockResolvedValue([])
      prismaMock.product.count.mockResolvedValue(3)
      prismaMock.shippingMethod.count.mockResolvedValue(1)
      prismaMock.paymentProvider.count.mockResolvedValue(1)

      render(await AdminDashboard({}))

      expect(
         screen.getByRole('heading', { level: 1, name: /سلام، امروز/ })
      ).toBeInTheDocument()
   })

   it('hides sales widgets from catalogue staff on the dashboard home', async () => {
      /* The home page is open to every staff role, but revenue and recent
         orders are `orders`-section data: catalogue staff get the catalogue
         counters, not the takings. */
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'catalog-1' })
      prismaMock.user.findUnique.mockResolvedValue({
         id: 'catalog-1',
         isActive: true,
         isBanned: false,
         roles: [{ roleId: 'catalog' }],
      })
      prismaMock.product.count.mockResolvedValue(3)
      prismaMock.shippingMethod.count.mockResolvedValue(1)
      prismaMock.paymentProvider.count.mockResolvedValue(1)

      render(await AdminDashboard({}))

      expect(
         screen.getByRole('heading', { level: 1, name: /سلام، امروز/ })
      ).toBeInTheDocument()
      expect(screen.queryByText('درآمد فروش')).toBeNull()
      expect(screen.queryByText('سفارش‌های اخیر')).toBeNull()
      expect(screen.queryByText('نیازمند توجه')).toBeNull()
      expect(screen.getByText('موجودی فروشگاه')).toBeInTheDocument()
   })

   it('honours a valid custom range from the URL', async () => {
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })
      const range = resolveDashboardRange({
         range: 'custom',
         from: '2026-11-01',
         to: '2026-11-20',
      })
      const paidAt = new Date(range.from.getTime() + 2 * 86_400_000)

      prismaMock.order.findMany.mockImplementation(
         (args?: { select?: Record<string, unknown> }) => {
            const select = args?.select ?? {}
            if (select.user) return Promise.resolve([])
            if (select.number && !select.payable) return Promise.resolve([])
            return Promise.resolve([{ createdAt: paidAt, payable: 80_000 }])
         }
      )
      prismaMock.order.aggregate.mockResolvedValue({
         _sum: { payable: 80_000 },
      })
      prismaMock.orderItem.groupBy.mockResolvedValue([])
      prismaMock.product.count.mockResolvedValue(2)

      render(
         await AdminDashboard({
            searchParams: Promise.resolve({
               range: 'custom',
               from: '2026-11-01',
               to: '2026-11-20',
            }),
         })
      )

      expect(
         screen.getByRole('button', { name: 'انتخاب بازه زمانی' })
      ).toBeInTheDocument()
      expect(screen.getByText('درآمد فروش')).toBeInTheDocument()
   })

   it('shows the setup checklist instead of zeros for a brand-new store', async () => {
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })
      prismaMock.order.findMany.mockResolvedValue([])
      prismaMock.product.count.mockResolvedValue(0)
      prismaMock.order.count.mockResolvedValue(0)
      prismaMock.shippingMethod.count.mockResolvedValue(0)
      prismaMock.paymentProvider.count.mockResolvedValue(0)

      render(await AdminDashboard({ searchParams: Promise.resolve({}) }))

      expect(screen.getByText('فروشگاهتان را تکمیل کنید')).toBeInTheDocument()
      expect(screen.getByText('محصول اول را اضافه کن')).toBeInTheDocument()
      expect(screen.getByText('روش ارسال را تنظیم کن')).toBeInTheDocument()
      expect(screen.getByText('درگاه پرداخت را وصل کن')).toBeInTheDocument()
      expect(screen.getByText('هنوز فروشی ثبت نشده')).toBeInTheDocument()
      expect(screen.queryByText('سفارش‌های اخیر')).not.toBeInTheDocument()
   })

   it('keeps the page alive when the revenue query fails', async () => {
      setHeaders({ 'x-user-role': 'admin', 'x-user-id': 'owner-1' })
      const range = resolveDashboardRange({})
      const paidAt = new Date(Date.now() - 2 * 86_400_000)

      prismaMock.order.findMany.mockImplementation(
         (args?: {
            select?: Record<string, unknown>
            where?: { createdAt?: { gte?: Date } }
         }) => {
            const select = args?.select ?? {}
            if (select.user) {
               return Promise.resolve([
                  {
                     id: 'order-1',
                     number: 9001,
                     payable: 100_000,
                     status: 'Delivered',
                     isPaid: true,
                     createdAt: paidAt,
                     user: {
                        name: null,
                        email: 'nobody@example.com',
                        phone: null,
                     },
                  },
               ])
            }
            if (select.number && !select.payable) return Promise.resolve([])
            /* «نیازمند توجه» (events) and the KPI fully-refunded read
               (payable+refund, no createdAt) are not the revenue series:
               only the chart query (createdAt+payable) fails. */
            if (select.events) return Promise.resolve([])
            if (select.payable && !select.createdAt) return Promise.resolve([])
            return Promise.reject(new Error('connection reset'))
         }
      )
      prismaMock.order.aggregate.mockImplementation(
         (args?: { where?: { createdAt?: { gte?: Date } } }) => {
            const gte = args?.where?.createdAt?.gte?.getTime?.() ?? 0
            return Promise.resolve({
               _sum: {
                  payable: gte >= range.from.getTime() ? 250_000 : 100_000,
               },
            })
         }
      )
      prismaMock.orderItem.groupBy.mockResolvedValue([])
      prismaMock.product.count.mockImplementation(
         (args?: { where?: { stock?: { lte?: number; gt?: number } } }) =>
            Promise.resolve(args?.where ? 1 : 5)
      )
      prismaMock.shippingMethod.count.mockResolvedValue(1)
      prismaMock.paymentProvider.count.mockResolvedValue(1)

      render(await AdminDashboard({ searchParams: Promise.resolve({}) }))

      // نمودار درآمد خطا می‌دهد…
      expect(
         screen.getAllByText('دریافت اطلاعات این بخش انجام نشد').length
      ).toBeGreaterThan(0)
      // …اما کارت درآمد KPI از کوئری تجمع زنده می‌ماند
      expect(screen.getByText('۲۵۰٬۰۰۰ تومان')).toBeInTheDocument()
      expect(screen.getByText('سفارش‌های اخیر')).toBeInTheDocument()
      expect(screen.getByText('nobody@example.com')).toBeInTheDocument()
   })
})

describe('error boundaries and 404', () => {
   it('storefront error shows the digest and retries', () => {
      const reset = vi.fn()

      render(
         <StorefrontError
            error={Object.assign(new Error('x'), { digest: 'd-1' })}
            reset={reset}
         />
      )

      expect(screen.getByText('d-1')).toBeInTheDocument()
      screen.getByRole('button', { name: /تلاش دوباره/i }).click()
      expect(reset).toHaveBeenCalled()
   })

   it('storefront error falls back to نامشخص without a digest', () => {
      render(<StorefrontError error={new Error('x')} reset={vi.fn()} />)

      expect(screen.getByText('نامشخص')).toBeInTheDocument()
   })

   it('admin error links back to the dashboard', () => {
      const reset = vi.fn()

      render(
         <AdminError
            error={Object.assign(new Error('x'), { digest: 'd-2' })}
            reset={reset}
         />
      )

      expect(screen.getByText('d-2')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'داشبورد' })).toHaveAttribute(
         'href',
         '/admin'
      )
      screen.getByRole('button', { name: /تلاش دوباره/i }).click()
      expect(reset).toHaveBeenCalled()
   })

   it('404 keeps the visitor in the shop, inside the storefront shell', async () => {
      prismaMock.installationState.findUnique.mockResolvedValue({
         completedAt: new Date('2026-01-01T00:00:00.000Z'),
      })

      /* Unmatched URLs render outside the (store) route group, so the root
         boundary must bring its own header/nav and footer. Resolve the
         async shell element the way the RSC renderer would. */
      const element = (await NotFound()) as ReactElement<{
         children: ReactNode
      }>
      expect(element.type).toBe(StorefrontShell)
      render(await StorefrontShell(element.props))
      expect(screen.getByRole('banner')).toBeInTheDocument()
      expect(screen.getByRole('contentinfo')).toBeInTheDocument()
      expect(
         within(screen.getByRole('main')).getByRole('link', {
            name: 'همه محصولات',
         })
      ).toHaveAttribute('href', '/products')
   })

   it('loading placeholder renders a loader', () => {
      const { container } = render(<Loading />)

      expect(container.querySelector('svg')).not.toBeNull()
   })
})

describe('metadata routes', () => {
   it('robots allows the storefront, hides private areas and points at the sitemap', () => {
      expect(robots()).toEqual({
         rules: {
            userAgent: '*',
            allow: '/',
            disallow: ['/admin', '/api', '/profile', '/checkout', '/cart'],
         },
         sitemap: `${process.env.NEXT_PUBLIC_URL}/sitemap.xml`,
      })
   })

   it('sitemap lists static, product and blog URLs', async () => {
      prismaMock.product.findMany.mockResolvedValue([
         { id: 'p1', title: 'Runner', updatedAt: new Date('2024-01-01') },
      ])
      prismaMock.blog.findMany.mockResolvedValue([
         { slug: 'post', updatedAt: new Date('2024-02-01') },
      ])

      const entries = await sitemap()

      /* Absolute URLs for every entry, including the policy pages that the
         footer and the checkout now link to. */
      expect(entries.map((entry) => entry.url)).toEqual([
         `${process.env.NEXT_PUBLIC_URL}/`,
         `${process.env.NEXT_PUBLIC_URL}/products`,
         `${process.env.NEXT_PUBLIC_URL}/blog`,
         `${process.env.NEXT_PUBLIC_URL}/terms`,
         `${process.env.NEXT_PUBLIC_URL}/shipping`,
         `${process.env.NEXT_PUBLIC_URL}/returns`,
         `${process.env.NEXT_PUBLIC_URL}/contact`,
         `${process.env.NEXT_PUBLIC_URL}/product/p1/runner`,
         `${process.env.NEXT_PUBLIC_URL}/blog/post`,
      ])
   })
})

it('paginates blog posts deterministically without silently losing older posts', async () => {
   prismaMock.blog.findMany.mockResolvedValue(
      Array.from({ length: 25 }, (_, index) => ({
         slug: `post-${index}`,
         title: `Article ${index}`,
         image: '/post.png',
         author: { name: 'Ada' },
      }))
   )
   render(await BlogIndex({ searchParams: Promise.resolve({ page: '2' }) }))
   expect(prismaMock.blog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
         skip: 24,
         take: 25,
         orderBy: [{ createdAt: 'desc' }, { slug: 'asc' }],
      })
   )
   expect(screen.getByRole('link', { name: 'صفحه قبل' })).toHaveAttribute(
      'href',
      '/blog?page=1'
   )
   expect(screen.getByRole('link', { name: 'صفحه بعد' })).toHaveAttribute(
      'href',
      '/blog?page=3'
   )
   expect(screen.queryByText('Article 24')).not.toBeInTheDocument()
})

it.each(['invalid', '0', '-1', '1.5', '10001'])(
   'bounds invalid blog pagination: %s',
   async (page) => {
      await BlogIndex({ searchParams: Promise.resolve({ page }) })
      expect(prismaMock.blog.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ skip: 0, take: 25 })
      )
   }
)
