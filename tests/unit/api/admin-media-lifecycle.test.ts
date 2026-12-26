import { DELETE } from '@/app/api/admin/media/[id]/route'
import { POST as bulkPost } from '@/app/api/admin/media/bulk/route'
import { GET as exportGet } from '@/app/api/admin/media/export/route'
import { POST as purgePost } from '@/app/api/admin/media/purge/route'
import { deleteProviderMedia } from '@/lib/media-provider'

import {
   ADMIN,
   call,
   get,
   json,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)
vi.mock('@/lib/media-provider', async (importOriginal) => {
   const actual = await importOriginal<typeof import('@/lib/media-provider')>()
   return {
      ...actual,
      deleteProviderMedia: vi
         .fn()
         .mockImplementation(() => Promise.resolve('deleted')),
   }
})

const asset = {
   id: 'media-1',
   provider: 'Blob',
   url: 'https://store1.public.blob.vercel-storage.com/avalunashop/image.png',
   pathname: 'avalunashop/image.png',
   name: 'image.png',
   alt: null,
   mime: 'image/png',
   bytes: 1200,
   width: 100,
   height: 80,
   folder: null,
   uploadedBy: 'owner-1',
   createdAt: new Date('2026-01-01T00:00:00.000Z'),
   updatedAt: new Date('2026-01-01T00:00:00.000Z'),
   deletedAt: null,
}

beforeEach(() => {
   silenceConsole()
   vi.mocked(deleteProviderMedia).mockReset()
   vi.mocked(deleteProviderMedia).mockResolvedValue('deleted')
   mockUserReads(prismaMock, null)
   prismaMock.mediaAsset.findFirst.mockResolvedValue(asset)
   prismaMock.mediaAsset.findMany.mockResolvedValue([asset])
   prismaMock.mediaAsset.update.mockResolvedValue({
      ...asset,
      deletedAt: new Date(),
   })
})

describe('media lifecycle and export APIs', () => {
   it('soft-deletes unreferenced media but refuses media that is in use', async () => {
      const request = get(ADMIN, `http://localhost/api/admin/media/${asset.id}`)
      const removed = await DELETE(request, call({ id: asset.id }))
      expect(removed.status).toBe(200)
      expect(prismaMock.mediaAsset.update).toHaveBeenCalledWith({
         where: { id: asset.id },
         data: { deletedAt: expect.any(Date) },
      })

      prismaMock.product.findMany.mockResolvedValueOnce([
         { id: 'product-1', title: 'Runner', images: [asset.url] },
      ])
      const blocked = await DELETE(request, call({ id: asset.id }))
      expect(blocked.status).toBe(409)
      expect(prismaMock.mediaAsset.update).toHaveBeenCalledTimes(1)
   })

   it('blocks group soft-delete when an asset is in use', async () => {
      prismaMock.product.findMany.mockResolvedValueOnce([
         { id: 'product-1', title: 'Runner', images: [asset.url] },
      ])
      const response = await bulkPost(
         json({ action: 'delete', ids: [asset.id] }, ADMIN)
      )
      expect(response.status).toBe(409)
      expect(prismaMock.mediaAsset.update).not.toHaveBeenCalled()
   })

   it('exports escaped CSV using the requested filters', async () => {
      prismaMock.mediaAsset.findMany.mockResolvedValueOnce([
         { ...asset, name: '=SUM(A1:A2)' },
      ])
      const response = await exportGet(
         get(
            ADMIN,
            'http://localhost/api/admin/media/export?source=blob&folder=product'
         )
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/csv')
      const bytes = new Uint8Array(await response.arrayBuffer())
      expect([bytes[0], bytes[1], bytes[2]]).toEqual([239, 187, 191])
      const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
      expect(csv).toContain('شناسه,ارائه‌دهنده,نام,متن جایگزین')
      expect(csv).toContain('تاریخ بارگذاری (شمسی)')
      expect(csv).toContain('1404/10/11')
      expect(csv).toContain("'=SUM(A1:A2)")
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               provider: 'Blob',
               folder: 'product',
            }),
         })
      )
   })

   it('uses a stable id cursor so purged rows can be paged without a missing DB cursor', async () => {
      prismaMock.mediaAsset.findMany.mockResolvedValueOnce([
         { ...asset, deletedAt: new Date('2025-01-01T00:00:00.000Z') },
      ])
      const response = await purgePost(json({ cursor: 'media-0' }, ADMIN))
      expect(response.status).toBe(200)
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({ id: { gt: 'media-0' } }),
            orderBy: { id: 'asc' },
         })
      )
   })

   it('does not purge a deletion younger than 30 full days', async () => {
      prismaMock.mediaAsset.findMany.mockResolvedValueOnce([])
      const response = await purgePost(json({}, ADMIN))
      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({
         purged: 0,
         failed: 0,
         nextCursor: null,
      })
      expect(prismaMock.mediaAsset.delete).not.toHaveBeenCalled()
   })
})

const hardUrl = (extra = '') =>
   `http://localhost/api/admin/media/${asset.id}?mode=hard${extra}`

describe('media hard delete', () => {
   it('refuses an in-use file without the explicit confirmation', async () => {
      prismaMock.blog.findMany.mockResolvedValueOnce([
         { slug: 'post-1', title: 'نوشته', image: asset.url, content: null },
      ])
      const response = await DELETE(
         get(ADMIN, hardUrl()),
         call({ id: asset.id })
      )
      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toMatchObject({
         message: 'MEDIA_IN_USE',
         usage: [{ kind: 'blog', label: 'نوشته' }],
      })
      expect(deleteProviderMedia).not.toHaveBeenCalled()
      expect(prismaMock.mediaAsset.delete).not.toHaveBeenCalled()
   })

   it('deletes from the provider then the DB and audits named usages when confirmed', async () => {
      prismaMock.blog.findMany.mockResolvedValueOnce([
         { slug: 'post-1', title: 'نوشته', image: asset.url, content: null },
      ])
      const response = await DELETE(
         get(ADMIN, hardUrl('&confirmInUse=1')),
         call({ id: asset.id })
      )
      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         hardDeleted: true,
         providerStatus: 'deleted',
      })
      expect(deleteProviderMedia).toHaveBeenCalledWith(
         'Blob',
         asset.pathname,
         asset.url,
         asset.mime
      )
      expect(prismaMock.mediaAsset.delete).toHaveBeenCalledWith({
         where: { id: asset.id },
      })
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               action: 'MEDIA_HARD_DELETE',
               entityId: asset.id,
               metadata: expect.objectContaining({
                  forcedInUse: true,
                  usage: [{ kind: 'blog', id: 'post-1', label: 'نوشته' }],
               }),
            }),
         })
      )
   })

   it('still cleans the DB record when the object is already gone or unconfigured', async () => {
      vi.mocked(deleteProviderMedia).mockResolvedValueOnce('already-gone')
      const gone = await DELETE(get(ADMIN, hardUrl()), call({ id: asset.id }))
      expect(gone.status).toBe(200)
      await expect(gone.json()).resolves.toMatchObject({
         providerStatus: 'already-gone',
      })

      vi.mocked(deleteProviderMedia).mockRejectedValueOnce(
         new Error('MEDIA_SOURCE_NOT_CONFIGURED')
      )
      const unconfigured = await DELETE(
         get(ADMIN, hardUrl()),
         call({ id: asset.id })
      )
      expect(unconfigured.status).toBe(200)
      await expect(unconfigured.json()).resolves.toMatchObject({
         providerStatus: 'not-configured',
      })
      expect(prismaMock.mediaAsset.delete).toHaveBeenCalledTimes(2)
   })

   it('keeps the DB record when the provider delete fails', async () => {
      vi.mocked(deleteProviderMedia).mockRejectedValueOnce(
         new Error('MEDIA_PROVIDER_DELETE_FAILED')
      )
      const response = await DELETE(
         get(ADMIN, hardUrl()),
         call({ id: asset.id })
      )
      expect(response.status).toBe(502)
      expect(prismaMock.mediaAsset.delete).not.toHaveBeenCalled()
   })
})
