import { createExportRoute } from '@/lib/admin/export'
import {
   type ProductSearchParams,
   buildProductOrderBy,
   buildProductWhere,
} from '@/lib/admin/product-filters'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'
interface Row {
   id: string
   title: string
   price: number
   discount: number
   stock: number
   isAvailable: boolean
   categories: { title: string }[]
   brand: { title: string } | null
   _count: { orders: number }
}
interface Query {
   params: ProductSearchParams
   categories?: Promise<{ id: string; parentId: string | null }[]>
}
const parse = (params: Record<string, string>): Query => ({
   params,
   categories: params.category
      ? prisma.category.findMany({ select: { id: true, parentId: true } })
      : undefined,
})

export const GET = createExportRoute<ReturnType<typeof parse>, Row>({
   section: 'products',
   rateKey: 'products-export',
   filenameBase: 'products',
   sheetName: 'محصولات',
   parse,
   count: async (query) =>
      prisma.product.count({
         where: buildProductWhere(query.params, await query.categories),
      }),
   fetch: async (query, take) =>
      prisma.product.findMany({
         where: buildProductWhere(query.params, await query.categories),
         select: {
            id: true,
            title: true,
            price: true,
            discount: true,
            stock: true,
            isAvailable: true,
            categories: { select: { title: true } },
            brand: { select: { title: true } },
            _count: { select: { orders: true } },
         },
         orderBy: buildProductOrderBy(query.params),
         take,
      }),
   columns: [
      { header: 'شناسه محصول', value: (row) => row.id, kind: 'text' },
      { header: 'نام محصول', value: (row) => row.title, kind: 'text' },
      { header: 'قیمت (تومان)', value: (row) => row.price, kind: 'number' },
      { header: 'تخفیف (تومان)', value: (row) => row.discount, kind: 'number' },
      {
         header: 'قیمت نهایی (تومان)',
         value: (row) => row.price - row.discount,
         kind: 'number',
      },
      { header: 'موجودی', value: (row) => row.stock, kind: 'number' },
      {
         header: 'تعداد فروش',
         value: (row) => row._count.orders,
         kind: 'number',
      },
      {
         header: 'قابل فروش',
         value: (row) => (row.isAvailable ? 'بله' : 'خیر'),
      },
      { header: 'دسته‌بندی', value: (row) => row.categories[0]?.title ?? '' },
      { header: 'برند', value: (row) => row.brand?.title ?? '' },
   ],
})
