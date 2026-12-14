import { productPath, productQuery, productSlug } from '@/lib/product-url'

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
