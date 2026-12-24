import {
   buildCodeWhere,
   getCodeOrderBy,
   parseCodesQuery,
} from '@/lib/admin/codes'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const CODES = 'codes' as const
const CODES_EXPORT = 'codes-export' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_codes_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   id: string
   code: string
   description: string | null
   percent: number
   stock: number
   maxDiscountAmount: number
   minOrderAmount: number
   startDate: Date
   endDate: Date
}
const parse = (params: Record<string, string>) => ({
   query: parseCodesQuery(params),
   now: new Date(),
})
export const GET = createExportRoute<ReturnType<typeof parse>, Row>({
   section: CODES,
   rateKey: CODES_EXPORT,
   filenameBase: CODES,
   sheetName: runtimeT('sheetNameLine29'),
   sensitive: true,
   parse,
   count: ({ query, now }) =>
      prisma.discountCode.count({ where: buildCodeWhere(query, now) }),
   fetch: ({ query, now }, take) =>
      prisma.discountCode.findMany({
         where: buildCodeWhere(query, now),
         select: {
            id: true,
            code: true,
            description: true,
            percent: true,
            stock: true,
            maxDiscountAmount: true,
            minOrderAmount: true,
            startDate: true,
            endDate: true,
         },
         orderBy: getCodeOrderBy(query.sort),
         take,
      }),
   columns: [
      { header: runtimeT('headerLine52'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine53'),
         value: (row) => row.code,
         kind: TEXT,
      },
      { header: runtimeT('headerLine54'), value: (row) => row.description },
      {
         header: runtimeT('headerLine55'),
         value: (row) => row.percent,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine56'),
         value: (row) => row.stock,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine58'),
         value: (row) => row.maxDiscountAmount,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine63'),
         value: (row) => row.minOrderAmount,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine67'),
         value: (row) => row.startDate,
         kind: DATE,
      },
      {
         header: runtimeT('headerLine68'),
         value: (row) => row.endDate,
         kind: DATE,
      },
   ],
})
