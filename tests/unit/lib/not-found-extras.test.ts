import { loadNotFoundExtras } from '@/lib/not-found-extras'
import { getStorefrontCategories } from '@/lib/storefront-categories'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/storefront-categories', () => ({
   getStorefrontCategories: vi.fn(),
}))

const categoriesMock = vi.mocked(getStorefrontCategories)

describe('loadNotFoundExtras', () => {
   it('returns no extras for an empty catalogue with no posts', async () => {
      categoriesMock.mockResolvedValue([])
      prismaMock.blog.findFirst.mockResolvedValue(null)

      await expect(loadNotFoundExtras()).resolves.toEqual({
         categories: [],
         latestPost: null,
      })
   })

   it('keeps only top-level categories and the latest published post', async () => {
      categoriesMock.mockResolvedValue([
         {
            id: 'root',
            title: 'کیف',
            image: null,
            parentId: null,
            sortOrder: 0,
            productCount: 3,
         },
         {
            id: 'child',
            title: 'کوله',
            image: null,
            parentId: 'root',
            sortOrder: 0,
            productCount: 1,
         },
      ])
      prismaMock.blog.findFirst.mockResolvedValue({
         slug: 'post',
         title: 'مقاله',
      })

      await expect(loadNotFoundExtras()).resolves.toEqual({
         categories: [{ id: 'root', title: 'کیف' }],
         latestPost: { slug: 'post', title: 'مقاله' },
      })
      expect(prismaMock.blog.findFirst).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({ isPublished: true }),
         })
      )
   })

   it('degrades to no extras instead of failing the 404 when reads fail', async () => {
      categoriesMock.mockRejectedValue(new Error('db down'))
      prismaMock.blog.findFirst.mockRejectedValue(new Error('db down'))

      await expect(loadNotFoundExtras()).resolves.toEqual({
         categories: [],
         latestPost: null,
      })
   })
})
