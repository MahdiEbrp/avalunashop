import { PATCH as productPATCH } from '@/app/api/admin/products/[productId]/route'
import { POST as productsPOST } from '@/app/api/admin/products/route'

import {
   ADMIN,
   call,
   json,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

/**
 * Slug + SEO on the product write routes: auto-generation from the title,
 * named 400/409 answers for a malformed/taken slug (the form turns them
 * into Persian toasts), and the audit diff carrying the new columns.
 */

const productBody = (over: Record<string, unknown> = {}) => ({
   title: 'کفش ورزشی',
   images: ['/products/shoe.webp'],
   price: 1000,
   discount: 0,
   stock: 5,
   brandId: 'brand-1',
   categoryIds: ['cat-1'],
   ...over,
})

const existingProduct = {
   id: 'p1',
   title: 'کفش ورزشی',
   description: null,
   slug: 'کفش-ورزشی',
   seoTitle: null,
   seoDescription: null,
   price: 1000,
   discount: 0,
   stock: 5,
   status: 'PUBLISHED',
   isAvailable: true,
   isFeatured: false,
   isFastDelivery: false,
   isPhysical: true,
   brandId: 'brand-1',
   categories: [{ id: 'cat-1' }],
}

const lastAuditData = (): Record<string, unknown> => {
   const calls = prismaMock.auditLog.create.mock.calls
   expect(calls.length).toBeGreaterThan(0)
   return (calls.at(-1)?.[0] as { data: Record<string, unknown> }).data
}

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   mockUserReads(prismaMock, null)
   prismaMock.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => fn(prismaMock)
   )
   prismaMock.brand.findUnique.mockResolvedValue({ id: 'brand-1' })
   prismaMock.category.findMany.mockResolvedValue([{ id: 'cat-1' }])
   prismaMock.product.findFirst.mockResolvedValue(null)
   prismaMock.productVariant.count.mockResolvedValue(0)
   prismaMock.categoryAttribute.findMany.mockResolvedValue([])
   prismaMock.productAttributeValue.groupBy.mockResolvedValue([])
})

describe('POST /api/admin/products — slug + SEO', () => {
   it('auto-generates the slug from the title and stores SEO overrides', async () => {
      prismaMock.product.create.mockResolvedValue({
         id: 'p-new',
         title: 'کفش ورزشی',
         slug: 'کفش-ورزشی',
      })

      const response = await productsPOST(
         json(
            productBody({
               slug: '',
               seoTitle: 'خرید کفش ورزشی',
               seoDescription: 'توضیحات سئو',
            }),
            ADMIN
         )
      )

      expect(response.status).toBe(201)
      const data = (
         prismaMock.product.create.mock.calls.at(-1)?.[0] as {
            data: Record<string, unknown>
         }
      ).data
      expect(data).toMatchObject({
         slug: 'کفش-ورزشی',
         seoTitle: 'خرید کفش ورزشی',
         seoDescription: 'توضیحات سئو',
      })
      expect(lastAuditData().metadata).toMatchObject({ slug: 'کفش-ورزشی' })
   })

   it('suffixes an auto slug that another product already owns', async () => {
      prismaMock.product.findFirst
         .mockResolvedValueOnce({ id: 'other' })
         .mockResolvedValue(null)
      prismaMock.product.create.mockResolvedValue({ id: 'p-new' })

      const response = await productsPOST(json(productBody(), ADMIN))

      expect(response.status).toBe(201)
      const data = (
         prismaMock.product.create.mock.calls.at(-1)?.[0] as {
            data: Record<string, unknown>
         }
      ).data
      expect(data.slug).toBe('کفش-ورزشی-2')
   })

   it('answers 409 PRODUCT_SLUG_TAKEN for an explicit taken slug', async () => {
      prismaMock.product.findFirst.mockResolvedValue({ id: 'other' })

      const response = await productsPOST(
         json(productBody({ slug: 'shoe-special' }), ADMIN)
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
         message: 'PRODUCT_SLUG_TAKEN',
      })
      expect(prismaMock.product.create).not.toHaveBeenCalled()
   })

   it('answers 400 INVALID_PRODUCT_SLUG for a malformed slug', async () => {
      const response = await productsPOST(
         json(productBody({ slug: 'دو کلمه' }), ADMIN)
      )

      expect(response.status).toBe(400)
      await expect(response.json()).resolves.toEqual({
         message: 'INVALID_PRODUCT_SLUG',
      })
      expect(prismaMock.product.create).not.toHaveBeenCalled()
   })

   it('maps a slug-index P2002 race to the slug conflict, not the SKU one', async () => {
      prismaMock.$transaction.mockRejectedValue(
         Object.assign(new Error('Unique constraint failed'), {
            code: 'P2002',
            meta: { target: ['slug'] },
         })
      )

      const response = await productsPOST(
         json(productBody({ slug: 'shoe-special' }), ADMIN)
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
         message: 'PRODUCT_SLUG_TAKEN',
      })
   })
})

const patchProduct = (body: unknown) =>
   productPATCH(json(body, ADMIN), call({ productId: 'p1' }))

const stubProductUpdate = (updated: Record<string, unknown>) => {
   prismaMock.product.findUnique.mockResolvedValue(existingProduct)
   prismaMock.product.update.mockResolvedValue(updated)
}

describe('PATCH /api/admin/products/[productId] — slug + SEO', () => {
   it('stores slug/SEO edits and diffs them into the audit trail', async () => {
      stubProductUpdate({
         ...existingProduct,
         slug: 'shoe-special',
         seoTitle: 'خرید کفش',
      })

      const response = await patchProduct({
         slug: 'shoe-special',
         seoTitle: 'خرید کفش',
         seoDescription: '',
      })

      expect(response.status).toBe(200)
      const data = (
         prismaMock.product.update.mock.calls.at(-1)?.[0] as {
            data: Record<string, unknown>
         }
      ).data
      expect(data).toMatchObject({
         slug: 'shoe-special',
         seoTitle: 'خرید کفش',
         seoDescription: null,
      })
      expect(lastAuditData().changes).toEqual({
         slug: { from: 'کفش-ورزشی', to: 'shoe-special' },
         seoTitle: { from: null, to: 'خرید کفش' },
      })
   })

   it('leaves the slug untouched when the patch omits it', async () => {
      stubProductUpdate({ ...existingProduct, title: 'نام تازه' })

      const response = await patchProduct({ title: 'نام تازه' })

      expect(response.status).toBe(200)
      const data = (
         prismaMock.product.update.mock.calls.at(-1)?.[0] as {
            data: Record<string, unknown>
         }
      ).data
      /* Undefined is Prisma's "leave untouched", not a write of null. */
      expect(data.slug).toBeUndefined()
      expect(data.seoTitle).toBeUndefined()
      expect(prismaMock.product.findFirst).not.toHaveBeenCalled()
   })

   it('regenerates the slug from the resulting title when sent empty', async () => {
      stubProductUpdate({
         ...existingProduct,
         title: 'نام تازه',
         slug: 'نام-تازه',
      })

      const response = await patchProduct({ title: 'نام تازه', slug: '' })

      expect(response.status).toBe(200)
      const data = (
         prismaMock.product.update.mock.calls.at(-1)?.[0] as {
            data: Record<string, unknown>
         }
      ).data
      expect(data.slug).toBe('نام-تازه')
   })

   it('answers 409 when another product owns the requested slug', async () => {
      stubProductUpdate(existingProduct)
      prismaMock.product.findFirst.mockResolvedValue({ id: 'other' })

      const response = await patchProduct({ slug: 'taken-slug' })

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
         message: 'PRODUCT_SLUG_TAKEN',
      })
      expect(prismaMock.product.update).not.toHaveBeenCalled()
   })
})
