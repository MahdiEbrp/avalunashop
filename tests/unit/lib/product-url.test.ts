import {
   isCanonicalProductSlug,
   productPath,
   productQuery,
   productSlug,
} from '@/lib/product-url'

describe('SEO product URLs', () => {
   it('keeps Persian readable when decoded and separates words with hyphens', () => {
      expect(productSlug('اندرویدباکس شیائومی مدل TV Box S')).toBe(
         'اندرویدباکس-شیائومی-مدل-tv-box-s'
      )
      expect(decodeURIComponent(productPath('p1', 'کفش ورزشی'))).toBe(
         '/product/p1/کفش-ورزشی'
      )
   })
   it('normalizes Arabic letter variants and removes URL delimiters', () => {
      expect(productSlug('كيف يک / مدل؟ #۲ & ۳')).toBe('کیف-یک-مدل-۲-۳')
      expect(productPath('a/b', 'Model / 1')).toBe('/product/a%2Fb/model-1')
   })
   it('bounds slug length and supplies a fallback for empty or emoji-only titles', () => {
      expect(productSlug('!!!')).toBe('product')
      expect(productSlug('')).toBe('product')
      expect(productSlug('🚀')).toBe('product')
      expect(productSlug('a'.repeat(200))).toHaveLength(120)
   })
   it('preserves query values only when explicitly requested for redirecting', () => {
      expect(
         productQuery({
            variant_id: 'v1',
            tag: ['one', 'two'],
            absent: undefined,
         })
      ).toBe('?variant_id=v1&tag=one&tag=two')
      expect(productQuery({})).toBe('')
      expect(productPath('p1', 'Shoe')).not.toContain('?')
   })
})

describe('canonical slug matching', () => {
   const title = 'جوراب ساقدار فانتزی زنانه طرح پاییز'
   it('accepts both Unicode and encoded forms of the generated URL', () => {
      const slug = productSlug(title)
      expect(isCanonicalProductSlug([slug], title)).toBe(true)
      expect(isCanonicalProductSlug([encodeURIComponent(slug)], title)).toBe(
         true
      )
   })
   it('requires one valid canonical segment and decodes only once', () => {
      const encoded = encodeURIComponent(productSlug(title))
      expect(isCanonicalProductSlug(undefined, title)).toBe(false)
      expect(isCanonicalProductSlug([], title)).toBe(false)
      expect(isCanonicalProductSlug(['old-name'], title)).toBe(false)
      expect(isCanonicalProductSlug([encoded, 'extra'], title)).toBe(false)
      expect(isCanonicalProductSlug(['%E0%A4%A'], title)).toBe(false)
      expect(isCanonicalProductSlug([encodeURIComponent(encoded)], title)).toBe(
         false
      )
   })
})

it('removes a trailing separator when the maximum slug length cuts between words', () => {
   const title = `${'a'.repeat(119)} b`
   expect(productSlug(title)).toBe('a'.repeat(119))
})
