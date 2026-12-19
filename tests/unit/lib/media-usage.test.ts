import { findMediaUsage, findMediaUsageForAssets } from '@/lib/media-usage'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const asset = {
   id: 'media-1',
   pathname: 'avalunashop/photo.png',
   url: 'https://store1.public.blob.vercel-storage.com/avalunashop/photo.png',
}

beforeEach(() => {
   prismaMock.product.findMany.mockResolvedValue([])
   prismaMock.productVariant.findMany.mockResolvedValue([])
   prismaMock.category.findMany.mockResolvedValue([])
   prismaMock.brand.findMany.mockResolvedValue([])
   prismaMock.banner.findMany.mockResolvedValue([])
   prismaMock.blog.findMany.mockResolvedValue([])
   prismaMock.appSetting.findMany.mockResolvedValue([])
})

describe('findMediaUsage', () => {
   it('finds direct references across catalog, variant, banner, blog, and nested content', async () => {
      prismaMock.product.findMany.mockResolvedValue([
         { id: 'product-1', title: 'محصول', images: [asset.url] },
      ])
      prismaMock.productVariant.findMany.mockResolvedValue([
         {
            id: 'variant-1',
            productId: 'product-1',
            image: asset.url,
            product: { title: 'محصول' },
         },
      ])
      prismaMock.category.findMany.mockResolvedValue([
         { id: 'category-1', title: 'دسته', image: asset.url },
      ])
      prismaMock.brand.findMany.mockResolvedValue([
         { id: 'brand-1', title: 'برند', logo: asset.url },
      ])
      prismaMock.banner.findMany.mockResolvedValue([
         { id: 'banner-1', label: 'بنر', image: asset.url, mobileImage: null },
      ])
      prismaMock.blog.findMany.mockResolvedValue([
         { slug: 'post-1', title: 'نوشته', image: asset.url },
      ])
      prismaMock.appSetting.findMany.mockResolvedValue([
         {
            key: 'store-content',
            label: 'محتوای فروشگاه',
            value: JSON.stringify({
               trust: [{ image: `${asset.url}?size=small#preview` }],
            }),
         },
      ])

      const usage = await findMediaUsage(asset)

      expect(usage.map(({ kind }) => kind)).toEqual([
         'product',
         'variant',
         'category',
         'brand',
         'banner',
         'blog',
         'content',
      ])
      expect(usage).toContainEqual({
         kind: 'content',
         id: 'store-content',
         label: 'محتوای فروشگاه',
         href: '/admin/settings/content',
      })
   })

   it('deduplicates multiple fields on one entity and batches assets', async () => {
      const second = { ...asset, id: 'media-2', url: `${asset.url}?v=2` }
      prismaMock.banner.findMany.mockResolvedValue([
         {
            id: 'banner-1',
            label: 'بنر',
            image: asset.url,
            mobileImage: asset.url,
         },
      ])

      const usage = await findMediaUsageForAssets([asset, second])

      expect(usage.get('media-1')).toEqual([
         {
            kind: 'banner',
            id: 'banner-1',
            label: 'بنر',
            href: '/admin/banners',
         },
      ])
      expect(usage.get('media-2')).toEqual([
         {
            kind: 'banner',
            id: 'banner-1',
            label: 'بنر',
            href: '/admin/banners',
         },
      ])
      expect(prismaMock.product.findMany).toHaveBeenCalledTimes(1)
   })
})
