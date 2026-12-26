import { GET } from '@/app/api/admin/media/route'
import { resetMediaAutoSyncForTests } from '@/lib/media-auto-sync'

import {
   ADMIN,
   get,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

const { listBlobsMock } = vi.hoisted(() => ({ listBlobsMock: vi.fn() }))
vi.mock('@vercel/blob', () => ({ list: listBlobsMock, del: vi.fn() }))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const asset = {
   id: 'media-1',
   provider: 'Blob',
   url: 'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png',
   pathname: 'avalunashop/abc12345.png',
   name: 'abc12345.png',
   alt: null,
   mime: 'image/png',
   bytes: 1200,
   width: null,
   height: null,
   folder: null,
   uploadedBy: 'owner-1',
   createdAt: new Date('2026-01-01T00:00:00.000Z'),
   updatedAt: new Date('2026-01-01T00:00:00.000Z'),
   deletedAt: null,
}

beforeEach(() => {
   silenceConsole()
   resetMediaAutoSyncForTests()
   listBlobsMock.mockReset()
   mockUserReads(prismaMock, null)
   prismaMock.mediaAsset.findMany.mockResolvedValue([])
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.mediaAsset.findUnique.mockResolvedValue(null)
   prismaMock.mediaAsset.upsert.mockResolvedValue(asset)
})

afterEach(() => {
   vi.unstubAllEnvs()
})

describe('GET /api/admin/media', () => {
   it('requires a media read permission before revealing configured sources', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'secret-token')
      prismaMock.user.findUnique.mockResolvedValue({
         id: 'owner-1',
         isActive: true,
         roles: [{ roleId: 'support' }],
      })

      const response = await GET(get(ADMIN))

      expect(response.status).toBe(403)
   })

   it('returns configured provider ids without disclosing secret values', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'secret-token')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'my-cloud')
      vi.stubEnv('CLOUDINARY_API_KEY', 'api-key')
      vi.stubEnv('CLOUDINARY_API_SECRET', 'api-secret')

      const response = await GET(get(ADMIN))

      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body).toEqual({ sources: ['blob', 'cloudinary'] })
      expect(JSON.stringify(body)).not.toContain('secret-token')
   })

   it('reads paged assets from the DB and preserves the MediaPicker response shape', async () => {
      prismaMock.mediaAsset.findMany.mockResolvedValue([asset])
      prismaMock.mediaAsset.count.mockResolvedValue(1)

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=blob')
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({
         source: 'blob',
         sources: [],
         total: 1,
         assets: [
            {
               id: 'media-1',
               provider: 'blob',
               url: asset.url,
               pathname: asset.pathname,
               name: asset.name,
               alt: null,
               folder: null,
               mime: 'image/png',
               width: null,
               height: null,
               uploadedAt: '2026-01-01T00:00:00.000Z',
               size: 1200,
               deletedAt: null,
               usage: [],
               usageCount: 0,
            },
         ],
         nextCursor: null,
         autoSync: { status: 'unconfigured', lastSyncedAt: null, imported: 0 },
      })
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: {
               deletedAt: null,
               provider: 'Blob',
               mime: { startsWith: 'image/' },
            },
            take: 49,
         })
      )
   })

   it('includes video assets only when explicitly requested by the library screen', async () => {
      const response = await GET(
         get(
            ADMIN,
            'http://localhost/api/admin/media?source=blob&includeVideos=1'
         )
      )

      expect(response.status).toBe(200)
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { deletedAt: null, provider: 'Blob' },
         })
      )
   })

   it('applies search, folder, date, size and unused filters at the DB boundary', async () => {
      const response = await GET(
         get(
            ADMIN,
            'http://localhost/api/admin/media?source=cloudinary&q=hero&folder=banner&unused=1&from=2026-01-01T00%3A00%3A00.000Z&minBytes=1024&sort=largest'
         )
      )

      expect(response.status).toBe(200)
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               deletedAt: null,
               provider: 'Cloudinary',
               folder: 'banner',
               OR: expect.arrayContaining([
                  { name: { contains: 'hero', mode: 'insensitive' } },
               ]),
               createdAt: { gte: new Date('2026-01-01T00:00:00.000Z') },
               bytes: { gte: 1024 },
            }),
            orderBy: [{ bytes: 'desc' }, { id: 'asc' }],
         })
      )
   })

   it('rejects malformed filters and invalid providers', async () => {
      const invalidProvider = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=remote')
      )
      expect(invalidProvider.status).toBe(400)

      const invalidSize = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=blob&minBytes=-1')
      )
      expect(invalidSize.status).toBe(400)
   })

   it('contains database failures without exposing internal details', async () => {
      prismaMock.mediaAsset.findMany.mockRejectedValue(new Error('db secret'))

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=blob')
      )

      expect(response.status).toBe(500)
      await expect(response.json()).resolves.toEqual({
         message: 'MEDIA_LIBRARY_UNAVAILABLE',
      })
   })
})

describe('GET /api/admin/media explorer completeness', () => {
   it('lists every provider and type with source=all&type=all, even unconfigured', async () => {
      prismaMock.mediaAsset.findMany.mockResolvedValue([asset])
      prismaMock.mediaAsset.count.mockResolvedValue(1)

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=all&type=all')
      )

      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body.sources).toEqual([])
      expect(body.assets).toHaveLength(1)
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ where: { deletedAt: null } })
      )
   })

   it('includes soft-deleted files only when asked', async () => {
      await GET(
         get(
            ADMIN,
            'http://localhost/api/admin/media?source=all&type=all&deleted=include'
         )
      )
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ where: {} })
      )
   })

   it('scans past a full batch of used files to fill an unused page', async () => {
      const used = Array.from({ length: 200 }, (_, index) => ({
         ...asset,
         id: `used-${index}`,
         url: `https://store1.public.blob.vercel-storage.com/avalunashop/used-${index}.png`,
         pathname: `avalunashop/used-${index}.png`,
         name: `used-${index}.png`,
      }))
      const free = { ...asset, id: 'free-1', name: 'free.png' }
      prismaMock.mediaAsset.findMany
         .mockResolvedValueOnce(used)
         .mockResolvedValueOnce([free])
      prismaMock.mediaAsset.count.mockResolvedValue(201)
      prismaMock.product.findMany.mockResolvedValueOnce([
         { id: 'p1', title: 'محصول', images: used.map((row) => row.url) },
      ])

      const response = await GET(
         get(
            ADMIN,
            'http://localhost/api/admin/media?source=all&type=all&usage=unused'
         )
      )

      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body.assets.map((row: { id: string }) => row.id)).toEqual([
         'free-1',
      ])
      expect(body.nextCursor).toBeNull()
      expect(body.total).toBe(1)
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledTimes(2)
   })

   it('returns usage chips with admin links on each row', async () => {
      prismaMock.mediaAsset.findMany.mockResolvedValue([asset])
      prismaMock.blog.findMany.mockResolvedValue([
         { slug: 'post-1', title: 'نوشته', image: asset.url, content: null },
      ])

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=all&type=all')
      )

      const body = await response.json()
      expect(body.assets[0].usage).toEqual([
         {
            kind: 'blog',
            id: 'post-1',
            label: 'نوشته',
            href: '/admin/blogs/post-1',
         },
      ])
      expect(body.assets[0].usageCount).toBe(1)
   })
})

describe('GET /api/admin/media auto-sync', () => {
   it('imports provider files before listing, so an empty index is not shown', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'blob-token')
      listBlobsMock.mockResolvedValue({
         blobs: [
            {
               url: asset.url,
               pathname: asset.pathname,
               uploadedAt: asset.createdAt,
               size: asset.bytes,
            },
         ],
         hasMore: false,
      })
      /* The listing query runs after the import, so it sees the new row. */
      prismaMock.mediaAsset.findMany.mockResolvedValue([asset])
      prismaMock.mediaAsset.count.mockResolvedValue(1)

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=all&type=all')
      )

      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body.assets).toHaveLength(1)
      expect(body.autoSync).toMatchObject({ status: 'synced', imported: 1 })
      expect(body.autoSync.lastSyncedAt).toEqual(expect.any(String))
      expect(prismaMock.mediaAsset.upsert).toHaveBeenCalledWith(
         expect.objectContaining({ where: { url: asset.url } })
      )

      /* An immediate second listing is throttled: no provider round-trip. */
      const second = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=all&type=all')
      )
      const secondBody = await second.json()
      expect(secondBody.autoSync.status).toBe('skipped')
      expect(listBlobsMock).toHaveBeenCalledTimes(1)
   })

   it('still lists indexed files when the provider is down', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'blob-token')
      listBlobsMock.mockRejectedValue(new Error('blob down'))
      prismaMock.mediaAsset.findMany.mockResolvedValue([asset])
      prismaMock.mediaAsset.count.mockResolvedValue(1)

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=all&type=all')
      )

      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body.assets).toHaveLength(1)
      expect(body.autoSync).toMatchObject({ status: 'failed', imported: 0 })
   })

   it('does not auto-sync mid-pagination', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'blob-token')

      const paged = await GET(
         get(
            ADMIN,
            'http://localhost/api/admin/media?source=all&type=all&cursor=media-1'
         )
      )
      expect(paged.status).toBe(200)
      const pagedBody = await paged.json()
      expect(pagedBody.autoSync).toBeNull()
      expect(listBlobsMock).not.toHaveBeenCalled()
   })
})
