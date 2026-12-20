import {
   filterCategoryTree,
   parseCategoriesQuery,
} from '@/lib/admin/categories'
import { createExportRoute } from '@/lib/admin/export'
import { type CategoryNode, buildCategoryTree } from '@/lib/category-tree'
import prisma from '@/lib/prisma'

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
   if (total > MAX_TREE_SIZE) throw new Error('CATEGORY_EXPORT_TREE_TOO_LARGE')
   const categories = await prisma.category.findMany({
      select: {
         id: true,
         title: true,
         description: true,
         image: true,
         parentId: true,
         sortOrder: true,
         isActive: true,
         _count: { select: { products: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
      take: MAX_TREE_SIZE,
   })
   const tree = filterCategoryTree(
      buildCategoryTree(
         categories.map((category) => ({
            ...category,
            productCount: category._count.products,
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
            path: [...parents, node.title].join(' > '),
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
   section: 'categories',
   rateKey: 'categories-export',
   filenameBase: 'categories',
   sheetName: 'دسته‌بندی‌ها',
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
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'نام', value: (row) => row.title, kind: 'text' },
      { header: 'مسیر کامل دسته', value: (row) => row.path, kind: 'text' },
      { header: 'وضعیت', value: (row) => (row.isActive ? 'فعال' : 'غیرفعال') },
      { header: 'ترتیب', value: (row) => row.sortOrder, kind: 'number' },
      {
         header: 'تعداد محصولات',
         value: (row) => row.productCount,
         kind: 'number',
      },
   ],
})
