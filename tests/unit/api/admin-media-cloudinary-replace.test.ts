import { POST as completePost } from '@/app/api/admin/media/[id]/replace/complete/route'
import { POST as signPost } from '@/app/api/admin/media/[id]/replace/sign/route'
import { createHash } from 'node:crypto'

import {
   ADMIN,
   call,
   json,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

const ASSET = {
   id: 'media-cloud-1',
   provider: 'Cloudinary',
   url: 'https://res.cloudinary.com/shop-cloud/image/upload/v1/avalunashop/campaign.png',
   pathname: 'avalunashop/campaign',
   name: 'campaign.png',
   alt: 'campaign',
   mime: 'image/png',
   bytes: 2048,
   width: 640,
   height: 480,
   folder: 'banner',
   uploadedBy: 'owner-1',
   createdAt: new Date('2026-01-01T00:00:00.000Z'),
   updatedAt: new Date('2026-01-01T00:00:00.000Z'),
   deletedAt: null,
}

const NEW_URL =
   'https://res.cloudinary.com/shop-cloud/image/upload/v2/avalunashop/campaign.webp'
const API_SECRET = 'test-cloudinary-secret'

function uploadSignature(publicId: string, version: number) {
   // SHA-1 is mandated by Cloudinary's upload response signature protocol.
   // eslint-disable-next-line sonarjs/hashing -- provider-specific signature fixture.
   return createHash('sha1')
      .update(`public_id=${publicId}&version=${version}${API_SECRET}`)
      .digest('hex')
}

beforeEach(() => {
   silenceConsole()
   mockUserReads(prismaMock, null)
   prismaMock.mediaAsset.findFirst.mockResolvedValue(ASSET)
   prismaMock.mediaAsset.update.mockResolvedValue({
      ...ASSET,
      url: NEW_URL,
      mime: 'image/webp',
      bytes: 4096,
      width: 800,
      height: 600,
   })
   prismaMock.product.findMany.mockResolvedValue([
      { id: 'product-1', images: [ASSET.url] },
   ])
   prismaMock.product.update.mockResolvedValue({})
   prismaMock.productVariant.updateMany.mockResolvedValue({ count: 1 })
   prismaMock.category.updateMany.mockResolvedValue({ count: 0 })
   prismaMock.brand.updateMany.mockResolvedValue({ count: 0 })
   prismaMock.banner.updateMany.mockResolvedValue({ count: 1 })
   prismaMock.blog.updateMany.mockResolvedValue({ count: 0 })
   prismaMock.appSetting.findMany.mockResolvedValue([
      {
         key: 'store-content',
         value: JSON.stringify({ trust: { image: ASSET.url } }),
      },
   ])
   prismaMock.appSetting.update.mockResolvedValue({})
   prismaMock.auditLog.create.mockResolvedValue({})
   vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'shop-cloud')
   vi.stubEnv('CLOUDINARY_API_KEY', 'public-key')
   vi.stubEnv('CLOUDINARY_API_SECRET', API_SECRET)
})

afterEach(() => {
   vi.unstubAllEnvs()
   vi.unstubAllGlobals()
})

describe('Cloudinary media replacement', () => {
   it('issues a signed overwrite scoped to one active media public id', async () => {
      const response = await signPost(json({}, ADMIN), call({ id: ASSET.id }))
      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
         targetPublicId: ASSET.pathname,
         folder: 'avalunashop',
         allowedFormats: 'jpg,jpeg,png,webp,avif',
         apiKey: 'public-key',
      })
      const assetRead = prismaMock.mediaAsset.findFirst.mock.calls.at(-1)?.[0]
      expect(assetRead).toMatchObject({
         where: { id: ASSET.id, provider: 'Cloudinary', deletedAt: null },
      })
   })

   it('rejects a forged response and does not update references', async () => {
      const response = await completePost(
         json(
            {
               public_id: 'avalunashop/other-image',
               version: 2,
               signature: uploadSignature('avalunashop/other-image', 2),
            },
            ADMIN
         ),
         call({ id: ASSET.id })
      )

      expect(response.status).toBe(400)
      expect(prismaMock.product.update).not.toHaveBeenCalled()
      expect(prismaMock.mediaAsset.update).not.toHaveBeenCalled()
   })

   it('re-fetches trusted provider metadata and updates all known URL references atomically', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn().mockResolvedValue(
            Response.json({
               public_id: ASSET.pathname,
               version: 2,
               secure_url: NEW_URL,
               format: 'webp',
               bytes: 4096,
               width: 800,
               height: 600,
            })
         )
      )

      const response = await completePost(
         json(
            {
               public_id: ASSET.pathname,
               version: 2,
               signature: uploadSignature(ASSET.pathname, 2),
            },
            ADMIN
         ),
         call({ id: ASSET.id })
      )

      expect(response.status).toBe(200)
      expect(prismaMock.product.update).toHaveBeenCalledWith({
         where: { id: 'product-1' },
         data: { images: [NEW_URL] },
      })
      expect(prismaMock.productVariant.updateMany).toHaveBeenCalledWith({
         where: { image: ASSET.url },
         data: { image: NEW_URL },
      })
      expect(prismaMock.appSetting.update).toHaveBeenCalledWith({
         where: { key: 'store-content' },
         data: { value: JSON.stringify({ trust: { image: NEW_URL } }) },
      })
      expect(prismaMock.mediaAsset.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { id: ASSET.id },
            data: expect.objectContaining({ url: NEW_URL, mime: 'image/webp' }),
         })
      )
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({ action: 'MEDIA_REPLACE' }),
         })
      )
   })
})
