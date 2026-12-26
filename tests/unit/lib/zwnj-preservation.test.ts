import { formSchema } from '@/app/admin/(dashboard)/products/[productId]/components/wizard-schema'
import { productSlug } from '@/lib/product-url'
import { searchVariants } from '@/lib/search'
import { slugify } from '@/lib/slugify'
import messages from '@/message/fa.json'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const ZWNJ = '\u200C'

/** Every string in the message catalogue, flattened. */
function allMessages(value: unknown): string[] {
   if (typeof value === 'string') return [value]
   if (value && typeof value === 'object') {
      return Object.values(value).flatMap((child) => allMessages(child))
   }
   return []
}

describe('نیم‌فاصله (ZWNJ) preservation', () => {
   it('keeps ZWNJ in product names and descriptions through the wizard schema', () => {
      const parsed = formSchema.parse({
         title: `جوراب راه${ZWNJ}راه سرمه${ZWNJ}ای`,
         description: `نیم${ZWNJ}ساق، مناسب فصل${ZWNJ}های سرد`,
         images: [],
         price: 100_000,
         discount: 0,
         stock: 1,
         categoryIds: ['cat-1'],
         brandId: 'brand-1',
      })
      expect(parsed.title).toBe(`جوراب راه${ZWNJ}راه سرمه${ZWNJ}ای`)
      expect(parsed.description).toContain(`نیم${ZWNJ}ساق`)
   })

   it('folds ZWNJ to a slug separator, consistently in both slugifiers', () => {
      expect(productSlug(`جوراب راه${ZWNJ}راه سرمه${ZWNJ}ای`)).toBe(
         'جوراب-راه-راه-سرمه-ای'
      )
      expect(slugify(`راه${ZWNJ}راه`)).toBe('راه-راه')
      expect(slugify(`دست${ZWNJ}دوز`)).toBe('دست-دوز')
      expect(slugify(`${ZWNJ}راه${ZWNJ}راه${ZWNJ}`)).toBe('راه-راه')
   })

   it('search still matches with or without ZWNJ, without mutating the query', () => {
      const query = `ثبت${ZWNJ}نام`
      const variants = searchVariants(query)
      expect(variants).toContain(query)
      expect(variants).toContain('ثبتنام')
      expect(query).toBe(`ثبت${ZWNJ}نام`)
   })

   it('fa.json labels carry ZWNJ and never the glued spelling', () => {
      const catalogue = allMessages(messages).join('\n')
      for (const label of [
         'دسته‌بندی',
         'آماده‌سازی',
         'بسته‌بندی',
         'تنوع‌ها',
         'کم‌موجودی',
         'تخفیف‌دار',
         'صفحه‌بندی',
         'اقدام‌ها',
         'علاقه‌مندی‌ها',
         'ثبت‌نام',
         'بیش‌ترین',
         'کم‌ترین',
         'پاک‌سازی',
      ]) {
         expect(catalogue).toContain(label)
         expect(catalogue).not.toContain(label.replaceAll(ZWNJ, ''))
      }
   })

   it('serves U+200C from a face with a real ZWNJ advance, first in the stack', () => {
      // Baloo's ZWNJ glyph advances 0, so «دسته‌بندی» rendered glued even
      // though the text was correct; globals.css must keep the Yekan
      // unicode-range face ahead of Baloo in --font-sans.
      const css = readFileSync(
         path.join(process.cwd(), 'src/app/globals.css'),
         'utf8'
      )
      expect(css).toContain('unicode-range: U+200C')
      const stack = css.slice(css.indexOf('--font-sans:'))
      expect(stack.indexOf("'Yekan ZWNJ'")).toBeLessThan(
         stack.indexOf('var(--font-baloo)')
      )
   })
})
