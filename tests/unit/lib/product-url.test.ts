import {
   isCanonicalProductSlug,
   isValidProductSlug,
   normalizeProductSlugInput,
   productPath,
   productQuery,
   productSlug,
   resolveProductSlug,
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

describe('stored product slug', () => {
   it('wins over the title-derived segment in paths and canonical checks', () => {
      expect(productPath('p1', 'کفش ورزشی', 'shoe-special')).toBe(
         '/product/p1/shoe-special'
      )
      expect(
         isCanonicalProductSlug(['shoe-special'], 'کفش ورزشی', 'shoe-special')
      ).toBe(true)
      /* The old title slug is stale once a slug is stored: the route
         redirects it instead of serving the product at two URLs. */
      expect(
         isCanonicalProductSlug(['کفش-ورزشی'], 'کفش ورزشی', 'shoe-special')
      ).toBe(false)
   })

   it('falls back to the title when no slug is stored or it is malformed', () => {
      expect(resolveProductSlug('کفش ورزشی', null)).toBe('کفش-ورزشی')
      expect(resolveProductSlug('کفش ورزشی')).toBe('کفش-ورزشی')
      expect(resolveProductSlug('کفش ورزشی', 'دو کلمه')).toBe('کفش-ورزشی')
      expect(decodeURIComponent(productPath('p1', 'کفش ورزشی', null))).toBe(
         '/product/p1/کفش-ورزشی'
      )
   })

   it('validates the segment shape a stored slug must have', () => {
      expect(isValidProductSlug('کفش-ورزشی-2')).toBe(true)
      expect(isValidProductSlug('tv-box-s')).toBe(true)
      expect(isValidProductSlug('')).toBe(false)
      expect(isValidProductSlug('-کفش')).toBe(false)
      expect(isValidProductSlug('کفش-')).toBe(false)
      expect(isValidProductSlug('کفش--ورزشی')).toBe(false)
      expect(isValidProductSlug('a'.repeat(121))).toBe(false)
   })

   it('normalises typed slug text without eating the trailing hyphen', () => {
      expect(normalizeProductSlugInput('')).toBe('')
      expect(normalizeProductSlugInput('!!!')).toBe('')
      expect(normalizeProductSlugInput('My Shoe')).toBe('my-shoe')
      expect(normalizeProductSlugInput('کفش-')).toBe('کفش-')
      expect(normalizeProductSlugInput('My ')).toBe('my-')
      expect(normalizeProductSlugInput('كيف يك')).toBe('کیف-یک')
   })
})
