import { POST } from '@/app/api/admin/media/sync/route'

import {
   ADMIN,
   json,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

const { listBlobsMock } = vi.hoisted(() => ({ listBlobsMock: vi.fn() }))
vi.mock('@vercel/blob', () => ({ list: listBlobsMock }))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const savedAsset = {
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
   listBlobsMock.mockReset()
   mockUserReads(prismaMock, null)
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.mediaAsset.findUnique.mockResolvedValue(null)
   prismaMock.mediaAsset.upsert.mockResolvedValue(savedAsset)
})

afterEach(() => {
   vi.unstubAllEnvs()
})

describe('POST /api/admin/media/sync', () => {
   it('requires media write permission', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
         id: 'owner-1',
         isActive: true,
         roles: [{ roleId: 'support' }],
      })

      const response = await POST(json({ provider: 'Blob' }, ADMIN))

      expect(response.status).toBe(403)
      expect(listBlobsMock).not.toHaveBeenCalled()
   })

   it('imports a bounded provider page idempotently and returns its continuation', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'blob-token')
      listBlobsMock.mockResolvedValue({
         blobs: [
            {
               url: savedAsset.url,
               pathname: savedAsset.pathname,
               contentType: savedAsset.mime,
               uploadedAt: savedAsset.createdAt,
               size: savedAsset.bytes,
            },
            {
               url: 'https://store1.public.blob.vercel-storage.com/other/ignore.png',
               pathname: 'other/ignore.png',
               contentType: 'image/png',
               uploadedAt: savedAsset.createdAt,
               size: 300,
            },
         ],
         hasMore: true,
         cursor: 'opaque-next',
      })

      const response = await POST(json({ provider: 'Blob' }, ADMIN))

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({
         provider: 'Blob',
         imported: 1,
         nextCursor: 'opaque-next',
      })
      expect(listBlobsMock).toHaveBeenCalledWith({
         prefix: 'avalunashop/',
         limit: 48,
         token: 'blob-token',
      })
      expect(prismaMock.mediaAsset.upsert).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { url: savedAsset.url },
            create: expect.objectContaining({
               provider: 'Blob',
               pathname: savedAsset.pathname,
            }),
            update: expect.not.objectContaining({ deletedAt: null }),
         })
      )
   })

   it('rejects invalid cursors and reports unconfigured providers', async () => {
      const invalid = await POST(json({ provider: 'Blob', cursor: '' }, ADMIN))
      expect(invalid.status).toBe(400)

      const missing = await POST(json({ provider: 'Cloudinary' }, ADMIN))
      expect(missing.status).toBe(503)
   })
})
