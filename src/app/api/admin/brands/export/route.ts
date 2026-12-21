import {
   buildBrandWhere,
   getBrandOrderBy,
   parseBrandsQuery,
} from '@/lib/admin/brands'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const BRANDS = 'brands' as const
const BRANDS_EXPORT = 'brands-export' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_brands_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   id: string
   title: string
   _count: { products: number }
}
export const GET = createExportRoute<ReturnType<typeof parseBrandsQuery>, Row>({
   section: BRANDS,
   rateKey: BRANDS_EXPORT,
   filenameBase: BRANDS,
   sheetName: runtimeT('sheetNameLine19'),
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
      { header: runtimeT('headerLine34'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine35'),
         value: (row) => row.title,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine37'),
         value: (row) => row._count.products,
         kind: NUMBER,
      },
   ],
})
