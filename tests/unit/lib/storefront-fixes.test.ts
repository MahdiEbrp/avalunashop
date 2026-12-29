import { excerptOf } from '@/lib/excerpt'
import { stripShopBrandSuffix } from '@/lib/product-seo'
import { sortByDisplayedPrice } from '@/lib/variants'

describe('sortByDisplayedPrice', () => {
   /* Live bug: least_expensive rendered 155k, 210k, 185k, 245k, 320k
      because the query sorted by the undiscounted base price while cards
      show the cheapest variant's final price. */
   const rows = [
      {
         id: 'a',
         price: 155_000,
         discount: 0,
         stock: 5,
         isAvailable: true,
         variants: [],
      },
      {
         id: 'b',
         price: 260_000,
         discount: 0,
         stock: 5,
         isAvailable: true,
         variants: [
            { price: 210_000, discount: 0, stock: 3, isAvailable: true },
         ],
      },
      {
         id: 'c',
         price: 240_000,
         discount: 55_000,
         stock: 5,
         isAvailable: true,
         variants: [],
      },
      {
         id: 'd',
         price: 245_000,
         discount: 0,
         stock: 5,
         isAvailable: true,
         variants: [
            { price: null, discount: null, stock: 2, isAvailable: true },
            { price: 320_000, discount: 0, stock: 2, isAvailable: true },
         ],
      },
   ]

   it('orders by displayed final price ascending', () => {
      expect(sortByDisplayedPrice(rows, 'asc').map((row) => row.id)).toEqual([
         'a',
         'c',
         'b',
         'd',
      ])
   })

   it('orders by displayed final price descending', () => {
      expect(sortByDisplayedPrice(rows, 'desc').map((row) => row.id)).toEqual([
         'd',
         'b',
         'c',
         'a',
      ])
   })

   it('breaks equal prices by id for stable pagination', () => {
      const equal = [
         { ...rows[0], id: 'z' },
         { ...rows[0], id: 'y' },
      ]
      expect(sortByDisplayedPrice(equal, 'asc').map((row) => row.id)).toEqual([
         'y',
         'z',
      ])
   })
})

describe('stripShopBrandSuffix', () => {
   it('removes a stored brand suffix the title template re-adds', () => {
      expect(stripShopBrandSuffix('جوراب زنانه | آوالوناشاپ')).toBe(
         'جوراب زنانه'
      )
      expect(stripShopBrandSuffix('جوراب | آوالونا شاپ')).toBe('جوراب')
      expect(stripShopBrandSuffix('جوراب | آوالوناشاپ | آوالونا شاپ')).toBe(
         'جوراب'
      )
   })

   it('keeps titles without a brand suffix untouched', () => {
      expect(stripShopBrandSuffix('جوراب زنانه')).toBe('جوراب زنانه')
      expect(stripShopBrandSuffix('آوالونا شاپ')).toBe('آوالونا شاپ')
   })
})

describe('excerptOf', () => {
   it('cuts at a word boundary with an ellipsis', () => {
      const text =
         'چطور جوراب مناسب هر فصل انتخاب کنیم تا پاهایتان همیشه راحت باشد'
      const excerpt = excerptOf(text, 40)
      expect(excerpt?.endsWith('…')).toBe(true)
      expect(text.startsWith(excerpt?.slice(0, -1) ?? '')).toBe(true)
      expect(excerpt).not.toContain('پاهایت…')
   })

   it('returns short text untouched and empty as null', () => {
      expect(excerptOf('کوتاه')).toBe('کوتاه')
      expect(excerptOf('  ')).toBeNull()
      expect(excerptOf(null)).toBeNull()
   })
})
