import {
   buildBrandWhere,
   getBrandOrderBy,
   parseBrandsQuery,
} from '@/lib/admin/brands'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'
interface Row {
   id: string
   title: string
   _count: { products: number }
}
export const GET = createExportRoute<ReturnType<typeof parseBrandsQuery>, Row>({
   section: 'brands',
   rateKey: 'brands-export',
   filenameBase: 'brands',
   sheetName: 'برندها',
   parse: parseBrandsQuery,
   count: (query) => prisma.brand.count({ where: buildBrandWhere(query) }),
   fetch: (query, take) =>
      prisma.brand.findMany({
         where: buildBrandWhere(query),
         select: {
            id: true,
            title: true,
            _count: { select: { products: true } },
         },
         orderBy: getBrandOrderBy(query.sort),
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'نام برند', value: (row) => row.title, kind: 'text' },
      {
         header: 'تعداد محصولات',
         value: (row) => row._count.products,
         kind: 'number',
      },
   ],
})
