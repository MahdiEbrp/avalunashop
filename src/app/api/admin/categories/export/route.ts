import {
   filterCategoryTree,
   parseCategoriesQuery,
} from '@/lib/admin/categories'
import { createExportRoute } from '@/lib/admin/export'
import {
   type CategoryNode,
   buildCategoryTree,
   subtreeProductCounts,
} from '@/lib/category-tree'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const CATEGORY_EXPORT_TREE_TOO_LARGE_2 =
   'CATEGORY_EXPORT_TREE_TOO_LARGE' as const
const SORT_ASCENDING = 'asc' as const
const VALUE_ = ' > ' as const
const CATEGORIES = 'categories' as const
const CATEGORIES_EXPORT = 'categories-export' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_categories_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   id: string
   title: string
   path: string
   isActive: boolean
   sortOrder: number
   productCount: number
}
const MAX_TREE_SIZE = 10_000

async function matchingRows(
   query: ReturnType<typeof parseCategoriesQuery>
): Promise<Row[]> {
   const total = await prisma.category.count()
   // The tree filter needs all ancestors; never export a silently incomplete tree.
   if (total > MAX_TREE_SIZE) throw new Error(CATEGORY_EXPORT_TREE_TOO_LARGE_2)
   const categories = await prisma.category.findMany({
      select: {
         id: true,
         title: true,
         description: true,
         image: true,
         parentId: true,
         sortOrder: true,
         isActive: true,
         products: { select: { id: true } },
      },
      orderBy: [{ sortOrder: SORT_ASCENDING }, { title: SORT_ASCENDING }],
      take: MAX_TREE_SIZE,
   })
   const { counts } = subtreeProductCounts(categories)
   const tree = filterCategoryTree(
      buildCategoryTree(
         categories.map((category) => ({
            ...category,
            productCount: counts.get(category.id) ?? 0,
         }))
      ),
      query
   )
   const result: Row[] = []
   const walk = (nodes: CategoryNode[], parents: string[]) => {
      for (const node of nodes) {
         result.push({
            id: node.id,
            title: node.title,
            path: [...parents, node.title].join(VALUE_),
            isActive: node.isActive,
            sortOrder: node.sortOrder,
            productCount: node.productCount,
         })
         walk(node.children, [...parents, node.title])
      }
   }
   walk(tree, [])
   return result
}
const parse = (params: Record<string, string>) => {
   const query = parseCategoriesQuery(params)
   return { rows: matchingRows(query) }
}
export const GET = createExportRoute<ReturnType<typeof parse>, Row>({
   section: CATEGORIES,
   rateKey: CATEGORIES_EXPORT,
   filenameBase: CATEGORIES,
   sheetName: runtimeT('sheetNameLine74'),
   parse,
   count: async (query) => {
      const rows = await query.rows
      return rows.length
   },
   fetch: async (query, take) => {
      const rows = await query.rows
      return rows.slice(0, take)
   },
   columns: [
      { header: runtimeT('headerLine85'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine86'),
         value: (row) => row.title,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine87'),
         value: (row) => row.path,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine88'),
         value: (row) =>
            row.isActive
               ? runtimeT('messageLine88')
               : runtimeT('messageLine88_2'),
      },
      {
         header: runtimeT('headerLine89'),
         value: (row) => row.sortOrder,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine91'),
         value: (row) => row.productCount,
         kind: NUMBER,
      },
   ],
})
