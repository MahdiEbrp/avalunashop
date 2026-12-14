import { productDetailFields, validPackagedWeight } from '@/lib/product-details'
import { isSafeVideoPathname, isSafeVideoUrl } from '@/lib/video-media'
import { z } from 'zod'

const schema = z.object(productDetailFields).refine(validPackagedWeight)
const key = `avalunashop/videos/${'a'.repeat(32)}.mp4`
const url = `https://store.public.blob.vercel-storage.com/${key}`

describe('product fulfillment details', () => {
   it('accepts legacy callers and nullable clears', () => {
      expect(schema.parse({})).toEqual({})
      expect(
         schema.safeParse({ weightGrams: null, videoUrl: null }).success
      ).toBe(true)
   })
   it('accepts ready-to-ship and integer gram values', () => {
      expect(
         schema.safeParse({
            weightGrams: 100,
            packagedWeightGrams: 150,
            preparationDays: 0,
            videoUrl: url,
         }).success
      ).toBe(true)
   })
   it.each([
      { weightGrams: 0 },
      { weightGrams: -1 },
      { weightGrams: 1.5 },
      { packagedWeightGrams: 1_000_001 },
      { preparationDays: 366 },
      { preparationDays: -1 },
      { weightGrams: 200, packagedWeightGrams: 100 },
      { videoUrl: 'javascript:alert(1)' },
   ])('rejects invalid details %j', (value) => {
      expect(schema.safeParse(value).success).toBe(false)
   })
   it('allows either weight independently', () => {
      expect(validPackagedWeight({ weightGrams: 200 })).toBe(true)
      expect(validPackagedWeight({ packagedWeightGrams: 200 })).toBe(true)
   })
})

describe('video upload boundary', () => {
   it('accepts only the generated video key shape', () => {
      expect(isSafeVideoPathname(key)).toBe(true)
      expect(isSafeVideoPathname(key.replace('.mp4', '.webm'))).toBe(true)
      expect(isSafeVideoPathname(key.replace('.mp4', '.html'))).toBe(false)
      expect(isSafeVideoPathname('../' + key)).toBe(false)
      expect(isSafeVideoUrl(url)).toBe(true)
   })
   it.each([
      'https://evil.test/' + key,
      // eslint-disable-next-line sonarjs/no-clear-text-protocols, unicorn/prefer-https -- rejection test
      'http://store.public.blob.vercel-storage.com/' + key,
      url + '?download=1',
      url + '#hash',
      url.replace('https://', 'https://user:pass@'),
      url.replace('.com/', '.com.evil.test/'),
      url.replace('.mp4', '.svg'),
      '/video.mp4',
   ])('rejects unsafe video %s', (value) => {
      expect(isSafeVideoUrl(value)).toBe(false)
   })
})
