import { categoryNavigationParams } from '@/lib/category-navigation'

it('drops only category-dependent filters and previous page state', () => {
   const source = new URLSearchParams(
      'q=bag&brand=Acme&sort=featured&isAvailable=true&page=4&attr.color=red&attr.color=blue&min_weight=2&max_weight=5&facets=color&other=keep'
   )
   const next = categoryNavigationParams(source)
   expect(next.toString()).toBe(
      'q=bag&brand=Acme&sort=featured&isAvailable=true&other=keep'
   )
   expect(source.getAll('attr.color')).toEqual(['red', 'blue'])
   expect(source.get('page')).toBe('4')
   expect(categoryNavigationParams(new URLSearchParams()).toString()).toBe('')
})
