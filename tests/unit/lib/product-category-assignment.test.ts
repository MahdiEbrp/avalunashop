import {
   categorySpecTitles,
   deepestCategoryIds,
   normalizeProductCategoryIds,
} from '@/lib/product-category-assignment'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

const hierarchy = [
   { id: 'electronics', parentId: null },
   { id: 'mobile', parentId: 'electronics' },
   { id: 'samsung', parentId: 'mobile' },
   { id: 'apple', parentId: 'mobile' },
   { id: 'bags', parentId: null },
]

it('keeps Samsung as the only direct assignment when its ancestors were also selected', () => {
   expect(
      deepestCategoryIds(['electronics', 'mobile', 'samsung'], hierarchy)
   ).toEqual(['samsung'])
   expect(deepestCategoryIds(['electronics', 'samsung'], hierarchy)).toEqual([
      'samsung',
   ])
})

it('preserves unrelated branches, siblings, order and unknown ids while removing duplicates', () => {
   expect(
      deepestCategoryIds(
         ['bags', 'samsung', 'apple', 'mobile', 'samsung', 'unknown'],
         hierarchy
      )
   ).toEqual(['bags', 'samsung', 'apple', 'unknown'])
   expect(deepestCategoryIds([], hierarchy)).toEqual([])
})

it('does not erase cyclic assignments or hang on corrupt ancestry', () => {
   const corrupt = [
      { id: 'a', parentId: 'b' },
      { id: 'b', parentId: 'a' },
   ]
   expect(deepestCategoryIds(['a', 'b'], corrupt)).toEqual(['a', 'b'])
   expect(
      deepestCategoryIds(['self'], [{ id: 'self', parentId: 'self' }])
   ).toEqual(['self'])
})

it('skips hierarchy reads for a single assignment and loads intermediate ancestors for multiple choices', async () => {
   expect(await normalizeProductCategoryIds(['samsung', 'samsung'])).toEqual([
      'samsung',
   ])
   expect(prismaMock.category.findMany).not.toHaveBeenCalled()
   prismaMock.category.findMany.mockResolvedValue(hierarchy)
   expect(
      await normalizeProductCategoryIds(['electronics', 'samsung'])
   ).toEqual(['samsung'])
   expect(prismaMock.category.findMany).toHaveBeenCalledWith({
      select: { id: true, parentId: true },
   })
})

describe('categorySpecTitles', () => {
   const tree = [
      { id: 'socks', title: 'جوراب', parentId: null },
      { id: 'women-socks', title: 'جوراب زنانه', parentId: 'socks' },
      { id: 'sport', title: 'ورزشی', parentId: null },
      { id: 'sport-socks', title: 'جوراب ورزشی', parentId: 'sport' },
   ]

   it('shows every selected category, ancestors included, root first', () => {
      // Storage kept only the deepest ticked category; specs must still
      // show the ancestor the admin selected alongside it.
      expect(
         categorySpecTitles([{ id: 'women-socks', title: 'جوراب زنانه' }], tree)
      ).toEqual(['جوراب', 'جوراب زنانه'])
   })

   it('keeps independent branches and de-duplicates shared ancestors', () => {
      expect(
         categorySpecTitles(
            [
               { id: 'women-socks', title: 'جوراب زنانه' },
               { id: 'sport-socks', title: 'جوراب ورزشی' },
               { id: 'women-socks', title: 'جوراب زنانه' },
            ],
            tree
         )
      ).toEqual(['جوراب', 'جوراب زنانه', 'ورزشی', 'جوراب ورزشی'])
   })

   it('survives unknown ids and cyclic ancestry', () => {
      expect(
         categorySpecTitles([{ id: 'gone', title: 'حذف‌شده' }], tree)
      ).toEqual(['حذف‌شده'])
      const corrupt = [
         { id: 'a', title: 'الف', parentId: 'b' },
         { id: 'b', title: 'ب', parentId: 'a' },
      ]
      expect(categorySpecTitles([{ id: 'a', title: 'الف' }], corrupt)).toEqual([
         'ب',
         'الف',
      ])
      expect(categorySpecTitles([], tree)).toEqual([])
   })
})
