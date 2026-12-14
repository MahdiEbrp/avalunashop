import { selectHomeDiscounts } from '@/lib/home-discounts'

function row(
   id: string,
   price = 100,
   discount = 10,
   stock = 5,
   isAvailable = true
) {
   return {
      product: { id, title: id, images: [], isFastDelivery: false },
      sale: { price, discount, stock, isAvailable },
   }
}

it('ranks by resolved percentage rather than discount amount and retains stable ties', () => {
   const input = [
      row('large', 1000, 100),
      row('small', 100, 50),
      row('tie', 200, 100),
   ]
   expect(selectHomeDiscounts(input).map(({ product }) => product.id)).toEqual([
      'small',
      'tie',
      'large',
   ])
   expect(input[0].product.id).toBe('large')
})
it('excludes unavailable, sold-out, undiscounted and zero-price rows', () => {
   expect(
      selectHomeDiscounts([
         row('ok'),
         row('off', 100, 10, 5, false),
         row('empty', 100, 10, 0),
         row('full', 100, 0),
         row('free', 0, 10),
      ]).map(({ product }) => product.id)
   ).toEqual(['ok'])
})
it('limits the selected rail, including the default twelve and an empty pool', () => {
   const input = Array.from({ length: 20 }, (_, i) => row(String(i)))
   expect(selectHomeDiscounts(input)).toHaveLength(12)
   expect(selectHomeDiscounts(input, 2)).toHaveLength(2)
   expect(selectHomeDiscounts([])).toEqual([])
})
