import {
   buildProductMetadata,
   productSeoFields,
   resolveProductSlugForWrite,
} from '@/lib/product-seo'
import { z } from 'zod'

/** In-memory slug table: slug -> owning product id. */
const lookupFrom =
   (taken: Record<string, string>) =>
   (slug: string): Promise<{ id: string } | null> =>
      Promise.resolve(taken[slug] ? { id: taken[slug] } : null)

describe('resolveProductSlugForWrite', () => {
   it('generates the slug from a Persian title when empty', async () => {
      await expect(
         resolveProductSlugForWrite({
            title: 'کفش ورزشی مدل TV Box',
            slug: '',
            lookup: lookupFrom({}),
         })
      ).resolves.toEqual({ ok: true, slug: 'کفش-ورزشی-مدل-tv-box' })
      await expect(
         resolveProductSlugForWrite({
            title: 'کفش ورزشی',
            slug: null,
            lookup: lookupFrom({}),
         })
      ).resolves.toEqual({ ok: true, slug: 'کفش-ورزشی' })
   })

   it('de-duplicates an auto-generated slug instead of failing the save', async () => {
      await expect(
         resolveProductSlugForWrite({
            title: 'کفش ورزشی',
            slug: '',
            lookup: lookupFrom({
               'کفش-ورزشی': 'p1',
               'کفش-ورزشی-2': 'p2',
            }),
         })
      ).resolves.toEqual({ ok: true, slug: 'کفش-ورزشی-3' })
   })

   it('keeps its own auto slug on the edit round-trip', async () => {
      await expect(
         resolveProductSlugForWrite({
            title: 'کفش ورزشی',
            slug: '',
            excludeProductId: 'p1',
            lookup: lookupFrom({ 'کفش-ورزشی': 'p1' }),
         })
      ).resolves.toEqual({ ok: true, slug: 'کفش-ورزشی' })
   })

   it('normalises an explicit slug like the canonical URL does', async () => {
      await expect(
         resolveProductSlugForWrite({
            title: 'هر عنوانی',
            slug: 'كيف-يك-Shoe',
            lookup: lookupFrom({}),
         })
      ).resolves.toEqual({ ok: true, slug: 'کیف-یک-shoe' })
   })

   it('rejects a malformed explicit slug with the named code', async () => {
      for (const slug of ['دو کلمه', '-شروع', 'پایان-', 'دو--خط', 'a/b']) {
         await expect(
            resolveProductSlugForWrite({
               title: 'کفش',
               slug,
               lookup: lookupFrom({}),
            })
         ).resolves.toEqual({ ok: false, code: 'INVALID_PRODUCT_SLUG' })
      }
   })

   it('reports a taken explicit slug, but not its own', async () => {
      const lookup = lookupFrom({ 'کفش-ورزشی': 'p1' })
      await expect(
         resolveProductSlugForWrite({
            title: 'دیگر',
            slug: 'کفش-ورزشی',
            excludeProductId: 'p2',
            lookup,
         })
      ).resolves.toEqual({ ok: false, code: 'PRODUCT_SLUG_TAKEN' })
      await expect(
         resolveProductSlugForWrite({
            title: 'دیگر',
            slug: 'کفش-ورزشی',
            excludeProductId: 'p1',
            lookup,
         })
      ).resolves.toEqual({ ok: true, slug: 'کفش-ورزشی' })
   })
})

describe('productSeoFields', () => {
   const schema = z.object({ ...productSeoFields })

   it('keeps an omitted SEO override undefined so PATCH leaves it untouched', () => {
      expect(schema.parse({})).toEqual({
         slug: undefined,
         seoTitle: undefined,
         seoDescription: undefined,
      })
   })

   it('clears an empty SEO override to null, the fallback state', () => {
      expect(schema.parse({ seoTitle: '  ', seoDescription: '' })).toEqual({
         slug: undefined,
         seoTitle: null,
         seoDescription: null,
      })
   })

   it('trims values and caps their length', () => {
      expect(schema.parse({ slug: ' کفش ', seoTitle: ' عنوان ' })).toEqual({
         slug: 'کفش',
         seoTitle: 'عنوان',
         seoDescription: undefined,
      })
      expect(() => schema.parse({ seoTitle: 'x'.repeat(121) })).toThrow()
      expect(() => schema.parse({ seoDescription: 'x'.repeat(321) })).toThrow()
   })
})

describe('buildProductMetadata', () => {
   it('prefers SEO overrides and the stored slug for the canonical', () => {
      const metadata = buildProductMetadata({
         id: 'p1',
         title: 'کفش ورزشی',
         description: 'توضیحات محصول',
         slug: 'shoe-special',
         seoTitle: 'خرید کفش ورزشی',
         seoDescription: 'توضیحات سئو',
         keywords: ['کفش'],
         images: ['/shoe.png'],
      })
      expect(metadata.title).toBe('خرید کفش ورزشی')
      expect(metadata.description).toBe('توضیحات سئو')
      expect(metadata.alternates?.canonical).toMatch(
         /\/product\/p1\/shoe-special$/
      )
      expect(metadata.openGraph).toMatchObject({
         title: 'خرید کفش ورزشی',
         description: 'توضیحات سئو',
      })
   })

   it('falls back to title/description and the title-derived slug', () => {
      const metadata = buildProductMetadata({
         id: 'p1',
         title: 'کفش ورزشی',
         description: 'توضیحات محصول',
         slug: null,
         seoTitle: null,
         seoDescription: ' '.repeat(3),
      })
      expect(metadata.title).toBe('کفش ورزشی')
      expect(metadata.description).toBe('توضیحات محصول')
      const canonical = metadata.alternates?.canonical
      expect(typeof canonical).toBe('string')
      expect(decodeURIComponent(canonical as string)).toMatch(
         /\/product\/p1\/کفش-ورزشی$/
      )
   })
})
