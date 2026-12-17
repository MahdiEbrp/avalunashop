import {
   parseBrandSelection,
   resolveBrandSelection,
} from '@/lib/brand-selection'
import {
   getDiscoveryBrandCounts,
   getDiscoveryCategoryCounts,
} from '@/lib/catalog-discovery-counts'
import { resolveStorefrontCategory } from '@/lib/storefront-category-tree'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

it('accepts bounded multi-brand ids and legacy titles without dropping unknown filters', () => {
   expect(parseBrandSelection(['a,b', 'b', 'c'])).toEqual(['a', 'b', 'c'])
   expect(parseBrandSelection(null)).toEqual([])
   expect(parseBrandSelection('a'.repeat(121))).toEqual([])
   expect(
      parseBrandSelection(Array.from({ length: 25 }, (_, i) => `b${i}`))
   ).toHaveLength(20)
   expect(
      resolveBrandSelection(
         ['a', 'برند', 'unknown'],
         [
            { id: 'a', title: 'الف' },
            { id: 'b', title: 'برند' },
         ]
      )
   ).toEqual(['a', 'b', ''])
})

it('counts each product once per ancestor and streams through bounded pages', async () => {
   const categories = [
      { id: 'root', parentId: null },
      { id: 'leaf', parentId: 'root' },
   ]
   prismaMock.product.findMany
      .mockResolvedValueOnce(
         Array.from({ length: 500 }, (_, i) => ({
            id: `p${i}`,
            categories: [{ id: 'root' }, { id: 'leaf' }],
         }))
      )
      .mockResolvedValueOnce([{ id: 'last', categories: [{ id: 'leaf' }] }])
   expect(
      await getDiscoveryCategoryCounts({ status: 'PUBLISHED' }, categories)
   ).toEqual({ root: 501, leaf: 501 })
   expect(prismaMock.product.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 500, cursor: { id: 'p499' }, skip: 1 })
   )
   expect(
      await getDiscoveryCategoryCounts({ status: 'PUBLISHED' }, categories)
   ).toEqual({ root: 501, leaf: 501 })
   expect(prismaMock.product.findMany).toHaveBeenCalledTimes(2)
})

it('aggregates brand counts with the supplied non-brand predicates', async () => {
   prismaMock.product.groupBy.mockResolvedValue([
      { brandId: 'a', _count: { _all: 3 } },
   ])
   expect(await getDiscoveryBrandCounts({ isAvailable: true })).toEqual({
      a: 3,
   })
   expect(prismaMock.product.groupBy).toHaveBeenCalledWith({
      by: ['brandId'],
      where: { isAvailable: true },
      _count: { _all: true },
   })
})

it('does not resolve ambiguous old category titles to an arbitrary branch', () => {
   const categories = ['a', 'b'].map((id) => ({
      id,
      title: 'لوازم',
      parentId: null,
      sortOrder: 0,
      productCount: 1,
   }))
   expect(resolveStorefrontCategory(categories, 'لوازم').subtreeIds).toEqual([])
   expect(resolveStorefrontCategory(categories, 'a').subtreeIds).toEqual(['a'])
})

it('invalidates discovery counts through the catalog tag used by admin writes', async () => {
   const { revalidateTag } = await import('next/cache')
   prismaMock.product.groupBy
      .mockResolvedValueOnce([{ brandId: 'a', _count: { _all: 1 } }])
      .mockResolvedValueOnce([{ brandId: 'a', _count: { _all: 2 } }])
   expect(await getDiscoveryBrandCounts({})).toEqual({ a: 1 })
   revalidateTag('catalog', { expire: 0 })
   expect(await getDiscoveryBrandCounts({})).toEqual({ a: 2 })
})

it('ignores missing memberships, unknown branches and cycles without inflating counts', async () => {
   prismaMock.product.findMany.mockResolvedValue([
      { id: 'none', categories: null },
      { id: 'unknown', categories: [{ id: 'missing' }] },
      { id: 'cycle', categories: [{ id: 'a' }, { id: 'b' }] },
   ])
   expect(await getDiscoveryCategoryCounts({}, [
      { id: 'a', parentId: 'b' },
      { id: 'b', parentId: 'a' },
   ])).toEqual({ a: 1, b: 1 })
})
