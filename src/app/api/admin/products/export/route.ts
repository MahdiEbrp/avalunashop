import { createExportRoute } from '@/lib/admin/export'
import {
   type ProductSearchParams,
   buildProductOrderBy,
   buildProductWhere,
} from '@/lib/admin/product-filters'
import prisma from '@/lib/prisma'
import { getSoldCounts } from '@/lib/sales'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const PRODUCTS = 'products' as const
const PRODUCTS_EXPORT = 'products-export' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_products_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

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
   sales: number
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
   section: PRODUCTS,
   rateKey: PRODUCTS_EXPORT,
   filenameBase: PRODUCTS,
   sheetName: runtimeT('sheetNameLine36'),
   parse,
   count: async (query) =>
      prisma.product.count({
         where: buildProductWhere(query.params, await query.categories),
      }),
   fetch: async (query, take) => {
      const products = await prisma.product.findMany({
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
         },
         orderBy: buildProductOrderBy(query.params),
         take,
      })
      /* Same definition as the list: units from sold orders only. */
      const soldCounts = await getSoldCounts(
         products.map((product) => product.id)
      )
      return products.map((product) => ({
         ...product,
         sales: soldCounts.get(product.id) ?? 0,
      }))
   },
   columns: [
      { header: runtimeT('headerLine60'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine61'),
         value: (row) => row.title,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine62'),
         value: (row) => row.price,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine63'),
         value: (row) => row.discount,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine65'),
         value: (row) => row.price - row.discount,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine69'),
         value: (row) => row.stock,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine71'),
         value: (row) => row.sales,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine76'),
         value: (row) =>
            row.isAvailable
               ? runtimeT('messageLine77')
               : runtimeT('messageLine77_2'),
      },
      {
         header: runtimeT('headerLine79'),
         value: (row) => row.categories[0]?.title ?? '',
      },
      {
         header: runtimeT('headerLine80'),
         value: (row) => row.brand?.title ?? '',
      },
   ],
})
