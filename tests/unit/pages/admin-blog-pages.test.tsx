import EditBlogPage from '@/app/admin/(dashboard)/blogs/[slug]/page'
import NewBlogPage from '@/app/admin/(dashboard)/blogs/new/page'
import BlogsAdminPage from '@/app/admin/(dashboard)/blogs/page'
import { render, screen } from '@testing-library/react'

import { prismaMock } from '../support/db'
import { openRadixOption, radixUser } from '../support/radix-select'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next-intl/server', () => ({
   getTranslations: () => Promise.resolve((key: string) => key),
}))
vi.mock('@/lib/require-admin-page', () => ({
   requireAdminPagePermission: () =>
      Promise.resolve({ id: 'owner-1', roles: ['owner'] }),
}))
vi.mock('next/navigation', () => ({
   notFound: () => {
      throw new Error('NOT_FOUND')
   },
   useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const author = { id: 'author-1', name: 'نویسنده', email: 'author@example.test' }
const post = {
   slug: 'guide',
   title: 'راهنما',
   image: '/cover.webp',
   description: 'خلاصه',
   content: '# متن',
   categories: ['راهنما'],
   keywords: ['خرید'],
   authorId: author.id,
   isPublished: true,
   publishedAt: null,
   createdAt: new Date('2025-01-01T00:00:00.000Z'),
   updatedAt: new Date('2025-01-02T00:00:00.000Z'),
   author: { name: author.name },
}

beforeEach(() => {
   vi.clearAllMocks()
})

describe('admin blog pages', () => {
   it('lists posts, search pagination links, author, and live status', async () => {
      prismaMock.blog.count.mockResolvedValue(76)
      prismaMock.blog.findMany.mockResolvedValue([post])
      const page = await BlogsAdminPage({
         searchParams: Promise.resolve({ page: '2', q: 'guide' }),
      })
      render(page)
      expect(screen.getByRole('table')).toHaveTextContent('راهنما')
      expect(screen.getByRole('table')).toHaveTextContent('نویسنده')
      expect(screen.getByRole('table')).toHaveTextContent('published')
      expect(screen.getByRole('table').parentElement).toHaveClass(
         'hidden',
         'md:block'
      )
      const cards = document.querySelectorAll('ul[class~="md:hidden"] > li')
      expect(cards).toHaveLength(1)
      expect(cards[0]).toHaveTextContent('راهنما')
      expect(
         cards[0].querySelector('a[href="/admin/blogs/guide"]')
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'قبلی' })).toHaveAttribute(
         'href',
         '/admin/blogs?page=1&q=guide'
      )
      expect(screen.getByRole('link', { name: 'بعدی' })).toHaveAttribute(
         'href',
         '/admin/blogs?page=3&q=guide'
      )
   })

   it('shows empty state and normalizes invalid page values', async () => {
      prismaMock.blog.count.mockResolvedValue(0)
      prismaMock.blog.findMany.mockResolvedValue([])
      const page = await BlogsAdminPage({
         searchParams: Promise.resolve({ page: '-4' }),
      })
      render(page)
      expect(screen.getByText('empty')).toBeInTheDocument()
      expect(prismaMock.blog.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ skip: 0, take: 25, where: {} })
      )
   })

   it('loads the new editor with authors and the edit editor with current post values', async () => {
      prismaMock.author.findMany.mockResolvedValue([author])
      render(await NewBlogPage())
      expect(screen.getByText('newPost')).toBeInTheDocument()
      /* The author picker is a Radix select: its options only exist once
         the listbox is open. */
      expect(
         await openRadixOption(
            radixUser(),
            screen.getByRole('combobox'),
            'نویسنده'
         )
      ).toBeInTheDocument()
      prismaMock.blog.findUnique.mockResolvedValue(post)
      const editPage = await EditBlogPage({
         params: Promise.resolve({ slug: 'guide' }),
      })
      render(editPage)
      expect(screen.getAllByDisplayValue('راهنما')).toHaveLength(1)
      /* Categories render as chips now, not a per-line textarea. */
      expect(
         screen.getByRole('button', { name: 'حذف راهنما' })
      ).toBeInTheDocument()
      expect(screen.getByDisplayValue('# متن')).toBeInTheDocument()
   })

   it('bootstraps the signed-in admin as author on a fresh install', async () => {
      /* No Author rows yet — the state that used to dead-end the editor.
         The actor's user record becomes the first author, preselected. */
      prismaMock.user.findUnique.mockResolvedValue({
         email: author.email,
         name: author.name,
         phone: null,
      })
      prismaMock.author.findUnique.mockResolvedValue(null)
      prismaMock.author.create.mockResolvedValue(author)
      prismaMock.author.findMany.mockResolvedValue([author])

      render(await NewBlogPage())

      expect(prismaMock.author.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: { email: author.email, name: author.name, phone: null },
         })
      )
      /* Preselected: the Radix trigger shows the bootstrapped author, and
         the open listbox marks that option selected. */
      const trigger = screen.getByRole('combobox')
      expect(trigger).toHaveTextContent('نویسنده')
      const option = await openRadixOption(radixUser(), trigger, 'نویسنده')
      expect(option).toHaveAttribute('aria-selected', 'true')
   })

   it('not-found is used for an unknown article', async () => {
      prismaMock.blog.findUnique.mockResolvedValue(null)
      prismaMock.author.findMany.mockResolvedValue([])
      await expect(
         EditBlogPage({ params: Promise.resolve({ slug: 'missing' }) })
      ).rejects.toThrow('NOT_FOUND')
   })
})
