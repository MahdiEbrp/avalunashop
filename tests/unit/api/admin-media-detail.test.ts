import { GET, PATCH } from '@/app/api/admin/media/[id]/route'

import {
   ADMIN,
   call,
   get,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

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

const patch = (body: unknown) =>
   new Request('http://localhost/api/admin/media/media-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', ...ADMIN },
      body: JSON.stringify(body),
   })

beforeEach(() => {
   silenceConsole()
   mockUserReads(prismaMock, null)
   prismaMock.mediaAsset.findFirst.mockResolvedValue(asset)
   prismaMock.mediaAsset.update.mockResolvedValue({
      ...asset,
      name: 'نام تازه',
   })
})

describe('/api/admin/media/[id]', () => {
   it('returns metadata with resolved usage for a reader', async () => {
      const response = await GET(get(ADMIN), call({ id: asset.id }))

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         asset: { id: asset.id, url: asset.url },
         usage: [],
      })
      expect(prismaMock.mediaAsset.findFirst).toHaveBeenCalledWith({
         where: { id: asset.id, deletedAt: null },
      })
   })

   it('refuses users without media read access and hides missing/deleted assets', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
         id: 'owner-1',
         isActive: true,
         roles: [{ roleId: 'support' }],
      })
      const forbidden = await GET(get(ADMIN), call({ id: asset.id }))
      expect(forbidden.status).toBe(403)

      mockUserReads(prismaMock, null)
      prismaMock.mediaAsset.findFirst.mockResolvedValue(null)
      const missing = await GET(get(ADMIN), call({ id: asset.id }))
      expect(missing.status).toBe(404)
   })

   it('patches allowed metadata and writes the diff in the same transaction', async () => {
      const response = await PATCH(
         patch({ name: 'نام تازه', alt: 'توضیح' }),
         call({ id: asset.id })
      )

      expect(response.status).toBe(200)
      expect(prismaMock.mediaAsset.update).toHaveBeenCalledWith({
         where: { id: asset.id },
         data: { name: 'نام تازه', alt: 'توضیح' },
      })
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               actorId: 'owner-1',
               action: 'MEDIA_UPDATE',
               entityType: 'MediaAsset',
               entityId: asset.id,
            }),
         })
      )
   })

   it('rejects empty, unknown, or oversized metadata patches', async () => {
      const empty = await PATCH(patch({}), call({ id: asset.id }))
      expect(empty.status).toBe(400)

      const unknown = await PATCH(
         patch({ url: 'https://attacker.example/a.png' }),
         call({ id: asset.id })
      )
      expect(unknown.status).toBe(400)

      const oversized = await PATCH(
         patch({ name: 'x'.repeat(181) }),
         call({ id: asset.id })
      )
      expect(oversized.status).toBe(400)
   })
})
