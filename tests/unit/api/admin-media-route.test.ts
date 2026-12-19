import { GET } from '@/app/api/admin/media/route'
import { ADMIN, get, prismaMock, silenceConsole } from './helpers'

const { listBlobsMock } = vi.hoisted(() => ({ listBlobsMock: vi.fn() }))
vi.mock('@vercel/blob', () => ({ list: listBlobsMock }))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const safeBlob = {
   url: 'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png',
   pathname: 'avalunashop/abc12345.png',
   contentType: 'image/png',
   uploadedAt: new Date('2026-01-01T00:00:00.000Z'),
   size: 1200,
}

beforeEach(() => {
   silenceConsole()
   listBlobsMock.mockReset()
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
})

afterEach(() => {
   vi.unstubAllEnvs()
   vi.unstubAllGlobals()
})

describe('GET /api/admin/media', () => {
   it('requires an admin before revealing configured media sources', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'secret-token')

      const response = await GET(get())

      expect(response.status).toBe(403)
      expect(listBlobsMock).not.toHaveBeenCalled()
   })

   it('lists only safe raster images from the configured Blob folder', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'secret-token')
      listBlobsMock.mockResolvedValue({
         blobs: [
            safeBlob,
            { ...safeBlob, url: 'https://attacker.example/file.png' },
            {
               ...safeBlob,
               url: 'https://store1.public.blob.vercel-storage.com/other/file.png',
            },
            {
               ...safeBlob,
               url: 'https://store1.public.blob.vercel-storage.com/avalunashop/video.mp4',
               pathname: 'avalunashop/video.mp4',
            },
         ],
         hasMore: true,
         cursor: 'opaque-next-page',
      })

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=blob')
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({
         source: 'blob',
         assets: [
            {
               url: safeBlob.url,
               name: 'abc12345.png',
               uploadedAt: '2026-01-01T00:00:00.000Z',
               size: 1200,
            },
         ],
         nextCursor: 'opaque-next-page',
      })
      expect(listBlobsMock).toHaveBeenCalledWith({
         prefix: 'avalunashop/',
         limit: 48,
         token: 'secret-token',
      })
   })

   it('returns only providers that have server-side credentials', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'secret-token')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'my-cloud')
      vi.stubEnv('CLOUDINARY_API_KEY', 'api-key')
      vi.stubEnv('CLOUDINARY_API_SECRET', 'api-secret')

      const response = await GET(get(ADMIN))

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({
         sources: ['blob', 'cloudinary'],
      })
   })

   it('lists only raster assets under the app folder from Cloudinary', async () => {
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'my-cloud')
      vi.stubEnv('CLOUDINARY_API_KEY', 'api-key')
      vi.stubEnv('CLOUDINARY_API_SECRET', 'api-secret')
      const fetchMock = vi.fn().mockResolvedValue(
         new Response(
            JSON.stringify({
               resources: [
                  {
                     secure_url:
                        'https://res.cloudinary.com/my-cloud/image/upload/v1/avalunashop/hero.webp',
                     public_id: 'avalunashop/hero',
                     format: 'webp',
                     created_at: '2026-01-01T00:00:00.000Z',
                     bytes: 900,
                  },
                  {
                     secure_url:
                        'https://res.cloudinary.com/my-cloud/image/upload/v1/other/private.png',
                     public_id: 'other/private',
                     format: 'png',
                     bytes: 100,
                  },
                  {
                     secure_url:
                        'https://res.cloudinary.com/my-cloud/image/upload/v1/avalunashop/unsafe.svg',
                     public_id: 'avalunashop/unsafe',
                     format: 'svg',
                     bytes: 100,
                  },
               ],
               next_cursor: 'cloudinary-next',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
         )
      )
      vi.stubGlobal('fetch', fetchMock)

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=cloudinary')
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({
         source: 'cloudinary',
         assets: [
            {
               url: 'https://res.cloudinary.com/my-cloud/image/upload/v1/avalunashop/hero.webp',
               name: 'hero.webp',
               uploadedAt: '2026-01-01T00:00:00.000Z',
               size: 900,
            },
         ],
         nextCursor: 'cloudinary-next',
      })
      expect(fetchMock.mock.calls[0][1]).toMatchObject({
         headers: { Authorization: expect.stringMatching(/^Basic /) },
         cache: 'no-store',
      })
   })

   it('returns no configured providers without disclosing secret values', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
      vi.stubEnv('CLOUDINARY_API_KEY', '')
      vi.stubEnv('CLOUDINARY_API_SECRET', '')

      const response = await GET(get(ADMIN))

      await expect(response.json()).resolves.toEqual({ sources: [] })
   })

   it('returns an empty final Blob page without a continuation cursor', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'secret-token')
      listBlobsMock.mockResolvedValue({ blobs: [], hasMore: false })

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=blob')
      )

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         assets: [],
         nextCursor: null,
      })
   })

   it('refuses a provider that is not configured and contains provider failures', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
      const missing = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=blob')
      )
      expect(missing.status).toBe(503)

      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'secret-token')
      listBlobsMock.mockRejectedValue(new Error('provider unavailable'))
      const failed = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=blob')
      )
      expect(failed.status).toBe(502)
   })

   it('contains a failed Cloudinary request without returning provider details', async () => {
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'my-cloud')
      vi.stubEnv('CLOUDINARY_API_KEY', 'api-key')
      vi.stubEnv('CLOUDINARY_API_SECRET', 'api-secret')
      vi.stubGlobal(
         'fetch',
         vi.fn().mockResolvedValue(new Response(null, { status: 500 }))
      )

      const response = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=cloudinary')
      )

      expect(response.status).toBe(502)
      await expect(response.json()).resolves.toEqual({
         message: 'MEDIA_LIBRARY_UNAVAILABLE',
      })
   })

   it('rejects an invalid provider and oversized provider cursor', async () => {
      const invalidSource = await GET(
         get(ADMIN, 'http://localhost/api/admin/media?source=remote')
      )
      expect(invalidSource.status).toBe(400)

      const response = await GET(
         get(
            ADMIN,
            `http://localhost/api/admin/media?source=blob&cursor=${'x'.repeat(2049)}`
         )
      )

      expect(response.status).toBe(400)
   })
})
