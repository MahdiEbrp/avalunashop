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
         image: null,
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
      expect(screen.getAllByRole('listitem')).toHaveLength(3)
      expect(screen.queryByText(/##/)).not.toBeInTheDocument()
   })
})
