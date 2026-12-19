import {
   DELETE as blogDELETE,
   GET as blogGET,
   PATCH as blogPATCH,
} from '@/app/api/admin/blogs/[slug]/route'
import { GET as blogsGET, POST as blogsPOST } from '@/app/api/admin/blogs/route'
import {
   blogInputSchema,
   blogPatchSchema,
   blogPublicationLabel,
   toBlogWriteData,
} from '@/lib/admin/blog-schema'

import { revalidatePath, revalidateTag } from '../support/cache'
import { prismaMock } from '../support/db'
import { ADMIN, call, get, json, mockUserReads } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

const validBlog = {
   slug: 'راهنمای-خرید',
   title: ' راهنمای خرید ',
   image: '/uploads/cover.webp',
   description: ' خلاصه مقاله ',
   content: '# متن',
   categories: ['راهنما'],
   keywords: ['خرید'],
   authorId: 'author-1',
   isPublished: true,
   publishedAt: null,
}
const route = (slug = 'راهنمای-خرید') => call({ slug })
const owner = () => {
   mockUserReads(prismaMock, null)
}
async function expectStatus(
   responsePromise: Promise<Response>,
   expected: number
) {
   const response = await responsePromise
   expect(response.status).toBe(expected)
}

beforeEach(() => {
   vi.clearAllMocks()
})

describe('blog input and publication helpers', () => {
   it('validates bounded content and rejects unsafe cover URLs and slugs', () => {
      expect(blogInputSchema.safeParse(validBlog).success).toBe(true)
      expect(
         blogInputSchema.safeParse({
            ...validBlog,
            image: 'javascript:alert(1)',
         }).success
      ).toBe(false)
      expect(
         blogInputSchema.safeParse({ ...validBlog, slug: '../bad' }).success
      ).toBe(false)
      expect(blogPatchSchema.safeParse({}).success).toBe(false)
      expect(blogPatchSchema.safeParse({ title: 'عنوان' }).success).toBe(true)
   })

   it('converts optional publication timestamps and labels drafts, scheduled, and live posts', () => {
      const instant = '2030-01-02T03:04:05.000Z'
      expect(toBlogWriteData({ publishedAt: instant })).toEqual({
         publishedAt: new Date(instant),
      })
      expect(toBlogWriteData({ publishedAt: null })).toEqual({
         publishedAt: null,
      })
      expect(toBlogWriteData({ title: 'عنوان' })).toEqual({ title: 'عنوان' })
      const now = new Date('2030-01-01T00:00:00.000Z')
      expect(blogPublicationLabel(false, new Date(instant), now)).toBe('draft')
      expect(blogPublicationLabel(true, new Date(instant), now)).toBe(
         'scheduled'
      )
      expect(blogPublicationLabel(true, null, now)).toBe('published')
      expect(
         blogPublicationLabel(true, new Date('2029-12-31T23:00:00.000Z'), now)
      ).toBe('published')
   })
})

describe('admin blog collection API', () => {
   it('requires permission for reads and writes', async () => {
      await expectStatus(blogsGET(get()), 403)
      await expectStatus(blogsPOST(json(validBlog)), 403)
   })

   it('lists a paginated and searched collection with author choices', async () => {
      owner()
      prismaMock.blog.count.mockResolvedValue(1)
      prismaMock.blog.findMany.mockResolvedValue([{ slug: validBlog.slug }])
      prismaMock.author.findMany.mockResolvedValue([{ id: 'author-1' }])
      const response = await blogsGET(
         get(ADMIN, 'http://localhost/api/admin/blogs?page=2&q=shoe')
      )
      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         total: 1,
         page: 2,
         pageSize: 25,
      })
      expect(prismaMock.blog.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            skip: 25,
            take: 25,
            where: {
               OR: [
                  { title: { contains: 'shoe', mode: 'insensitive' } },
                  { slug: { contains: 'shoe', mode: 'insensitive' } },
               ],
            },
         })
      )
   })

   it('creates a valid blog post and invalidates public pages', async () => {
      owner()
      prismaMock.blog.create.mockResolvedValue({ slug: validBlog.slug })
      const response = await blogsPOST(json(validBlog, ADMIN))
      expect(response.status).toBe(201)
      expect(prismaMock.blog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ title: 'راهنمای خرید' }),
         })
      )
      expect(revalidateTag).toHaveBeenCalledWith('blog-mdx', { expire: 0 })
      expect(revalidatePath).toHaveBeenCalledWith(`/blog/${validBlog.slug}`)
   })

   it('rejects invalid content, duplicate slugs, and unexpected storage errors', async () => {
      owner()
      await expectStatus(
         blogsPOST(json({ ...validBlog, image: 'javascript:bad' }, ADMIN)),
         400
      )
      prismaMock.blog.create.mockRejectedValueOnce({ code: 'P2002' })
      await expectStatus(blogsPOST(json(validBlog, ADMIN)), 409)
      prismaMock.blog.create.mockRejectedValueOnce(new Error('database down'))
      await expectStatus(blogsPOST(json(validBlog, ADMIN)), 500)
   })
})

describe('admin blog item API', () => {
   it('requires permission and returns 404 for a missing post', async () => {
      await expectStatus(blogGET(get(), route()), 403)
      await expectStatus(blogPATCH(json({ title: 'x' }), route()), 403)
      await expectStatus(blogDELETE(get(), route()), 403)
      owner()
      prismaMock.blog.findUnique.mockResolvedValue(null)
      await expectStatus(blogGET(get(ADMIN), route()), 404)
      await expectStatus(blogPATCH(json({ title: 'x' }, ADMIN), route()), 404)
      await expectStatus(blogDELETE(get(ADMIN), route()), 404)
   })

   it('returns an existing post and updates it with duplicate and error handling', async () => {
      owner()
      prismaMock.blog.findUnique.mockResolvedValue({ slug: validBlog.slug })
      const getResponse = await blogGET(get(ADMIN), route())
      expect(getResponse.status).toBe(200)
      prismaMock.blog.update.mockResolvedValue({ slug: validBlog.slug })
      const patched = await blogPATCH(
         json({ title: 'عنوان جدید' }, ADMIN),
         route()
      )
      expect(patched.status).toBe(200)
      expect(revalidatePath).toHaveBeenCalledWith('/')
      prismaMock.blog.update.mockRejectedValueOnce({ code: 'P2002' })
      await expectStatus(
         blogPATCH(json({ slug: 'different' }, ADMIN), route()),
         409
      )
      prismaMock.blog.update.mockRejectedValueOnce(new Error('database down'))
      await expectStatus(blogPATCH(json({ title: 'x' }, ADMIN), route()), 500)
   })

   it('rejects invalid patches and deletes with cache invalidation', async () => {
      owner()
      await expectStatus(blogPATCH(json({}, ADMIN), route()), 400)
      prismaMock.blog.findUnique.mockResolvedValue({ slug: validBlog.slug })
      prismaMock.blog.delete.mockResolvedValue({ slug: validBlog.slug })
      const deleted = await blogDELETE(get(ADMIN), route())
      expect(deleted.status).toBe(200)
      await expect(deleted.json()).resolves.toEqual({
         deleted: true,
         slug: validBlog.slug,
      })
      prismaMock.blog.findUnique.mockResolvedValue({ slug: validBlog.slug })
      prismaMock.blog.delete.mockRejectedValueOnce(new Error('database down'))
      await expectStatus(blogDELETE(get(ADMIN), route()), 500)
   })
})
