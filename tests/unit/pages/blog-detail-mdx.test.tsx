import BlogPostPage from '@/app/(store)/(routes)/blog/[slug]/page'
import { render, screen } from '@testing-library/react'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})

/* Regression: production /blog/[slug] 500ed with "Cannot read properties
   of null (reading 'useState')" because the page rendered the client
   MDXRemote from next-mdx-remote inside a server component. This test
   deliberately does NOT mock next-mdx-remote, so the real RSC compiler
   renders the real post structure. */
describe('blog detail MDX rendering', () => {
   it('renders headings and list of a real post without throwing', async () => {
      prismaMock.blog.findMany.mockResolvedValue([])
      prismaMock.blog.findFirst.mockResolvedValue({
         slug: 'choosing-seasonal-socks',
         title: 'چطور جوراب مناسب هر فصل انتخاب کنیم؟',
         image: '/cover.webp',
         description: 'راهنمای انتخاب جوراب برای چهار فصل',
         categories: ['راهنمای خرید'],
         keywords: [],
         publishedAt: new Date('2026-12-26T00:00:00Z'),
         createdAt: new Date('2026-12-26T00:00:00Z'),
         content: [
            'جوراب شاید کوچک‌ترین بخش استایل شما باشد.',
            '',
            '## پاییز: تعادل گرما و راحتی',
            'پاییز فصل جوراب‌های ساقدار نخی است.',
            '',
            '## سه نکته برای عمر بیشتر جوراب',
            '- جوراب را پشت‌ورو بشویید.',
            '- از خشک‌کن با حرارت بالا پرهیز کنید.',
            '- برای هر فصل چند جفت جدا داشته باشید.',
            '',
            '## جمع‌بندی',
            'با انتخاب درست، راحت‌ترید.',
         ].join('\n'),
         author: { name: 'مهدی ابراهیم پور' },
      })

      render(
         await BlogPostPage({
            params: Promise.resolve({ slug: 'choosing-seasonal-socks' }),
         })
      )

      expect(
         screen.getByRole('heading', { name: 'پاییز: تعادل گرما و راحتی' })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('heading', { name: 'جمع‌بندی' })
      ).toBeInTheDocument()
      expect(document.querySelectorAll('article ul.list-disc li')).toHaveLength(
         3
      )
      expect(screen.queryByText(/##/)).not.toBeInTheDocument()

      /* Article chrome: hero cover, category chip, author/date/reading
         meta, and styled (not preflight-reset) headings and lists. */
      expect(screen.getByAltText('تصویر کاور مقاله')).toBeInTheDocument()
      expect(screen.getByText('راهنمای خرید')).toBeInTheDocument()
      expect(screen.getByText('مهدی ابراهیم پور')).toBeInTheDocument()
      expect(screen.getByText(/۱۴۰۵/)).toBeInTheDocument()
      expect(screen.getByText(/دقیقه مطالعه/)).toBeInTheDocument()
      const heading = screen.getByRole('heading', {
         name: 'پاییز: تعادل گرما و راحتی',
      })
      expect(heading.className).toContain('text-2xl')
      expect(heading.className).toContain('font-bold')
      const list = document.querySelector<HTMLElement>('article ul.list-disc')
      expect(list?.className).toContain('list-disc')
      expect(list?.className).toContain('ps-6')
      expect(
         screen
            .getByRole('heading', {
               name: 'چطور جوراب مناسب هر فصل انتخاب کنیم؟',
            })
            .closest('article')?.className
      ).not.toContain('text-justify')

      /* Jump-to-section TOC: every link targets a rendered heading id. */
      expect(screen.getAllByText('در این مقاله').length).toBeGreaterThan(0)
      const tocLinks = screen
         .getAllByRole('link')
         .filter((link) => link.getAttribute('href')?.startsWith('#'))
      expect(tocLinks.length).toBeGreaterThanOrEqual(3)
      for (const link of tocLinks) {
         const id = link.getAttribute('href')?.slice(1)
         expect(id).toBeTruthy()
         expect(
            document.querySelector(`[id="${CSS.escape(id ?? '')}"]`)
         ).not.toBeNull()
      }
      expect(heading.id).toBe('پاییز-تعادل-گرما-و-راحتی')
   })

   it('hides the table of contents for short posts', async () => {
      prismaMock.blog.findMany.mockResolvedValue([])
      prismaMock.blog.findFirst.mockResolvedValue({
         slug: 'short',
         title: 'کوتاه',
         image: null,
         description: null,
         categories: [],
         keywords: [],
         publishedAt: null,
         createdAt: new Date('2026-12-26T00:00:00Z'),
         content: 'فقط یک پاراگراف.\n\n## تنها تیتر\nمتن.',
         author: { name: 'مهدی ابراهیم پور' },
      })

      render(await BlogPostPage({ params: Promise.resolve({ slug: 'short' }) }))

      expect(screen.queryByText('در این مقاله')).not.toBeInTheDocument()
   })
})
