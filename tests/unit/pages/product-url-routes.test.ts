import CanonicalProductPage from '@/app/(store)/(routes)/product/[productId]/[[...slug]]/page'
import LegacyProductPage from '@/app/(store)/(routes)/products/[productId]/page'
import ProductPage from '@/app/(store)/(routes)/products/[productId]/product-page'
import { productPath } from '@/lib/product-url'

import { prismaMock } from '../support/db'
import { NotFoundError, RedirectError } from '../support/navigation'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/navigation', () => import('../support/navigation'))
vi.mock('@/app/(store)/(routes)/products/[productId]/product-page', () => ({
   default: vi.fn(() => 'product-content'),
   generateMetadata: vi.fn(),
}))

beforeEach(() => {
   vi.mocked(ProductPage).mockClear()
   prismaMock.product.findFirst.mockResolvedValue({ title: 'کفش ورزشی' })
})

it('permanently redirects a legacy URL while preserving variant selection and attribution', async () => {
   await expect(
      LegacyProductPage({
         params: Promise.resolve({ productId: 'p1' }),
         searchParams: Promise.resolve({
            variant_id: 'v2',
            utm_source: 'mail',
         }),
      })
   ).rejects.toMatchObject({
      url: productPath('p1', 'کفش ورزشی') + '?variant_id=v2&utm_source=mail',
   })
})

it.each([
   { slug: undefined },
   { slug: ['old-name'] },
   { slug: ['extra', 'segments'] },
])(
   'redirects missing or stale slugs %j to the current product title',
   async ({ slug }) => {
      await expect(
         CanonicalProductPage({
            params: Promise.resolve({ productId: 'p1', slug }),
         })
      ).rejects.toBeInstanceOf(RedirectError)
      expect(ProductPage).not.toHaveBeenCalled()
   }
)

it('serves the product at its canonical slug', async () => {
   expect(
      await CanonicalProductPage({
         params: Promise.resolve({ productId: 'p1', slug: ['کفش-ورزشی'] }),
      })
   ).toBe('product-content')
   expect(ProductPage).toHaveBeenCalled()
})

it('does not redirect missing, draft or archived products to a public URL', async () => {
   prismaMock.product.findFirst.mockResolvedValue(null)
   await expect(
      LegacyProductPage({ params: Promise.resolve({ productId: 'missing' }) })
   ).rejects.toBeInstanceOf(NotFoundError)
   await expect(
      CanonicalProductPage({
         params: Promise.resolve({ productId: 'missing', slug: ['anything'] }),
      })
   ).rejects.toBeInstanceOf(NotFoundError)
   expect(prismaMock.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'missing', status: 'PUBLISHED' } })
   )
})

it('serves an encoded Persian canonical slug instead of redirecting back to the same URL', async () => {
   const title = 'جوراب ساقدار فانتزی زنانه طرح پاییز'
   prismaMock.product.findFirst.mockResolvedValue({ title })
   const canonical = productPath('cmxmy22ds000d08lg0isjn3mf', title)
   const encodedSlug = canonical.split('/').at(-1)
   if (!encodedSlug) throw new Error('missing canonical slug')
   expect(
      await CanonicalProductPage({
         params: Promise.resolve({
            productId: 'cmxmy22ds000d08lg0isjn3mf',
            slug: [encodedSlug],
         }),
      })
   ).toBe('product-content')
   expect(ProductPage).toHaveBeenCalled()
})

it('redirects legacy URLs without adding an empty query string', async () => {
   await expect(LegacyProductPage({ params: Promise.resolve({ productId: 'p1' }) })).rejects.toMatchObject({ url: productPath('p1', 'کفش ورزشی') })
})

it('preserves multi-value query parameters when repairing a stale canonical slug', async () => {
   await expect(CanonicalProductPage({
      params: Promise.resolve({ productId: 'p1', slug: ['stale'] }),
      searchParams: Promise.resolve({ variant_id: 'v2', tag: ['one', 'two'] }),
   })).rejects.toMatchObject({ url: productPath('p1', 'کفش ورزشی') + '?variant_id=v2&tag=one&tag=two' })
   expect(ProductPage).not.toHaveBeenCalled()
})

it('serves the stored slug and redirects the old title slug to it', async () => {
   prismaMock.product.findFirst.mockResolvedValue({
      title: 'کفش ورزشی',
      slug: 'shoe-special',
   })
   expect(
      await CanonicalProductPage({
         params: Promise.resolve({ productId: 'p1', slug: ['shoe-special'] }),
      })
   ).toBe('product-content')

   /* Existing /product/<id>/<title-slug> URLs keep working: they permanent-
      redirect to the stored slug instead of 404ing or duplicating content. */
   await expect(
      CanonicalProductPage({
         params: Promise.resolve({ productId: 'p1', slug: ['کفش-ورزشی'] }),
      })
   ).rejects.toMatchObject({ url: '/product/p1/shoe-special' })
   await expect(
      LegacyProductPage({ params: Promise.resolve({ productId: 'p1' }) })
   ).rejects.toMatchObject({ url: '/product/p1/shoe-special' })
})
