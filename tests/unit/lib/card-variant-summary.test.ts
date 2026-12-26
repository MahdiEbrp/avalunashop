import { toProductSummary } from '@/lib/product-mapper'
import { summarizeVariantsForCard } from '@/lib/variants'

const base = { price: 100_000, discount: 0, stock: 0, isAvailable: true }

const value = (
   title: string,
   axisSort: number,
   label: string,
   sortOrder: number,
   colorCode: string | null = null
) => ({
   optionValue: {
      value: label,
      colorCode,
      sortOrder,
      option: { title, sortOrder: axisSort },
   },
})

describe('summarizeVariantsForCard', () => {
   it('ranges only over buyable variants and strikes sold-out values', () => {
      const summary = summarizeVariantsForCard(base, [
         {
            price: 100_000,
            discount: 10_000,
            stock: 3,
            isAvailable: true,
            optionValues: [
               value('سایز', 0, '۴۰', 0),
               value('رنگ', 1, 'مشکی', 0, '#111111'),
            ],
         },
         {
            price: 200_000,
            discount: 100_000,
            stock: 2,
            isAvailable: true,
            optionValues: [
               value('سایز', 0, '۴۱', 1),
               value('رنگ', 1, 'مشکی', 0, '#111111'),
            ],
         },
         {
            /* Cheapest and most discounted, but sold out: it must not set
               the range floor or the «تا ٪…» badge. */
            price: 50_000,
            discount: 45_000,
            stock: 0,
            isAvailable: true,
            optionValues: [
               value('سایز', 0, '۴۲', 2),
               value('رنگ', 1, 'سفید', 1, '#ffffff'),
            ],
         },
      ])

      expect(summary.count).toBe(3)
      expect(summary.availableCount).toBe(2)
      expect(summary.minFinalPrice).toBe(90_000)
      expect(summary.maxFinalPrice).toBe(100_000)
      expect(summary.maxDiscountPercent).toBe(50)
      expect(summary.axes).toEqual([
         {
            title: 'سایز',
            values: [
               { value: '۴۰', colorCode: null, available: true },
               { value: '۴۱', colorCode: null, available: true },
               { value: '۴۲', colorCode: null, available: false },
            ],
         },
         {
            title: 'رنگ',
            values: [
               { value: 'مشکی', colorCode: '#111111', available: true },
               { value: 'سفید', colorCode: '#ffffff', available: false },
            ],
         },
      ])
   })

   it('inherits base price/discount and reports no range when uniform', () => {
      const summary = summarizeVariantsForCard({ ...base, discount: 20_000 }, [
         { price: null, discount: null, stock: 1, isAvailable: true },
         { price: null, discount: null, stock: 1, isAvailable: true },
      ])
      expect(summary.minFinalPrice).toBe(80_000)
      expect(summary.maxFinalPrice).toBe(80_000)
      expect(summary.axes).toEqual([])
   })

   it('returns an empty summary for variant-less and unavailable products', () => {
      expect(summarizeVariantsForCard(base, []).count).toBe(0)
      expect(summarizeVariantsForCard(base).count).toBe(0)
      const hidden = summarizeVariantsForCard({ ...base, isAvailable: false }, [
         { price: 10, discount: 9, stock: 5, isAvailable: true },
      ])
      expect(hidden.availableCount).toBe(0)
      expect(hidden.maxDiscountPercent).toBe(0)
      expect(hidden.minFinalPrice).toBe(0)
   })
})

describe('toProductSummary variant summary', () => {
   const product = {
      id: 'p1',
      title: 'جوراب',
      slug: null,
      description: null,
      price: 100_000,
      discount: 0,
      stock: 0,
      isAvailable: true,
      isFastDelivery: false,
      images: [],
      brand: { id: 'b1', title: 'آوالونا', logo: null },
      categories: [{ id: 'c1', title: 'جوراب', description: null }],
      variants: [
         {
            price: 120_000,
            discount: 0,
            stock: 4,
            isAvailable: true,
            optionValues: [value('سایز', 0, '۴۰', 0)],
         },
      ],
   }

   it('attaches the summary only when variants exist', () => {
      const withVariants = toProductSummary(product)
      expect(withVariants.variantSummary?.count).toBe(1)
      expect(withVariants.price).toBe(120_000)
      expect(withVariants.stock).toBe(4)

      const without = toProductSummary({
         ...product,
         stock: 7,
         variants: [],
      })
      expect(without.variantSummary).toBeUndefined()
      expect(without.stock).toBe(7)
   })
})
