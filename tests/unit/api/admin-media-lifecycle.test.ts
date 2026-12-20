import { DELETE } from '@/app/api/admin/media/[id]/route'
import { POST as bulkPost } from '@/app/api/admin/media/bulk/route'
import { GET as exportGet } from '@/app/api/admin/media/export/route'
import { POST as purgePost } from '@/app/api/admin/media/purge/route'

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
      deleteProviderMedia: vi.fn().mockImplementation(() => Promise.resolve()),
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
      expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xEF, 0xBB, 0xBF])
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
