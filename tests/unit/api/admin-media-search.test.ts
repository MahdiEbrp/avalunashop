import { GET as exportGet } from '@/app/api/admin/media/export/route'
import { GET as listGet } from '@/app/api/admin/media/route'
import { GET as searchGet } from '@/app/api/admin/search/route'
import { findMediaUsageForAssets } from '@/lib/media-usage'

import {
   ADMIN,
   get,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)
vi.mock('@/lib/media-usage', () => ({
   findMediaUsageForAssets: vi.fn(),
}))
vi.mock('@/lib/media-auto-sync', () => ({
   autoSyncMediaProviders: vi.fn().mockResolvedValue(null),
}))

const row = (id: string) => ({
   id,
   provider: 'Blob',
   url: `https://example.com/${id}.png`,
   pathname: `${id}.png`,
   name: `${id}.png`,
   alt: null,
   folder: 'product',
   mime: 'image/png',
   width: 10,
   height: 10,
   bytes: 100,
   createdAt: new Date('2026-01-01T00:00:00.000Z'),
   updatedAt: new Date('2026-01-01T00:00:00.000Z'),
   deletedAt: null,
})

beforeEach(() => {
   silenceConsole()
   mockUserReads(prismaMock, null)
   vi.mocked(findMediaUsageForAssets).mockReset()
   vi.mocked(findMediaUsageForAssets).mockResolvedValue(new Map())
   prismaMock.mediaAsset.count.mockResolvedValue(0)
})

describe('media usage-scan cursor', () => {
   it('resumes after the last scanned row when the scan budget runs out', async () => {
      let batch = 0
      prismaMock.mediaAsset.findMany.mockImplementation(() => {
         const current = batch
         batch += 1
         return Promise.resolve(
            Array.from({ length: 200 }, (_, index) =>
               row(`b${current}-${index}`)
            )
         )
      })
      /* Only the very first scanned row is used. */
      vi.mocked(findMediaUsageForAssets).mockImplementation((rows) =>
         Promise.resolve(
            new Map(
               rows
                  .filter((asset) => asset.id === 'b0-0')
                  .map((asset) => [asset.id, [{ type: 'product' } as never]])
            )
         )
      )

      const response = await listGet(
         get(
            ADMIN,
            'http://localhost/api/admin/media?source=all&type=all&usage=used&cursor=seed'
         )
      )
      expect(response.status).toBe(200)
      const body = (await response.json()) as {
         assets: { id: string }[]
         nextCursor: string | null
         total: number | null
      }
      expect(body.assets.map((asset) => asset.id)).toEqual(['b0-0'])
      /* 10 batches x 200 = the 2000 scan budget; resume at the frontier,
         not after b0-0 (which would re-show it next page). */
      expect(body.nextCursor).toBe('b9-199')
      expect(body.total).toBeNull()
   })
})

describe('media export filters', () => {
   it('honours usage, type and deleted filters', async () => {
      prismaMock.mediaAsset.count.mockResolvedValue(1)
      prismaMock.mediaAsset.findMany.mockResolvedValue([row('used-1')])
      vi.mocked(findMediaUsageForAssets).mockResolvedValue(
         new Map([['used-1', [{ type: 'product' } as never]]])
      )

      const response = await exportGet(
         get(
            ADMIN,
            'http://localhost/api/admin/media/export?usage=used&type=video&deleted=include&q=used'
         )
      )
      expect(response.status).toBe(200)
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               mime: { startsWith: 'video/' },
            }),
         })
      )
      const where = prismaMock.mediaAsset.findMany.mock.calls[0][0].where
      expect(where.deletedAt).toBeUndefined()
      expect(JSON.stringify(where.OR)).toContain('pathname')
   })
})

describe('admin global search', () => {
   it('finds products and orders for an owner', async () => {
      prismaMock.product.findMany.mockResolvedValue([
         { id: 'p1', title: 'جوراب آوالونا', status: 'PUBLISHED' },
      ])
      prismaMock.order.findMany.mockResolvedValue([
         {
            id: 'o1',
            number: 7,
            status: 'Processing',
            user: { name: 'سارا', phone: '09120000000' },
         },
      ])

      const response = await searchGet(
         get(ADMIN, 'http://localhost/api/admin/search?q=جوراب')
      )
      expect(response.status).toBe(200)
      const body = (await response.json()) as {
         products: { href: string }[]
         orders: { href: string; label: string }[]
      }
      expect(body.products[0].href).toBe('/admin/products/p1')
      expect(body.orders[0].href).toBe('/admin/orders/o1')
      expect(body.orders[0].label).toContain('#7')
   })

   it('rejects anonymous callers', async () => {
      const response = await searchGet(
         get({}, 'http://localhost/api/admin/search?q=جوراب')
      )
      expect(response.status).toBe(403)
   })
})
