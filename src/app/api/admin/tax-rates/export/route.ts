import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const PERCENT_SCALE = 100
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const INSENSITIVE = 'insensitive' as const
const TAX_RATES = 'tax-rates' as const
const TAX_RATES_EXPORT = 'tax-rates-export' as const
const SORT_ASCENDING = 'asc' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_tax_rates_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'

interface TaxRow {
   id: string
   title: string
   rate: number
   isActive: boolean
   appliesToShipping: boolean
   priority: number
   createdAt: Date
}
const parse = (params: Record<string, string>) => ({
   q: params.q?.trim().slice(0, PERCENT_SCALE),
   status:
      params.status === ACTIVE || params.status === INACTIVE
         ? params.status
         : undefined,
})
const where = (query: ReturnType<typeof parse>) => ({
   ...(query.q ? { title: { contains: query.q, mode: INSENSITIVE } } : {}),
   ...(query.status ? { isActive: query.status === ACTIVE } : {}),
})
export const GET = createExportRoute<ReturnType<typeof parse>, TaxRow>({
   section: TAX_RATES,
   rateKey: TAX_RATES_EXPORT,
   filenameBase: TAX_RATES,
   sheetName: runtimeT('sheetNameLine32'),
   parse,
   count: (query) => prisma.taxRate.count({ where: where(query) }),
   fetch: (query, take) =>
      prisma.taxRate.findMany({
         where: where(query),
         select: {
            id: true,
            title: true,
            rate: true,
            isActive: true,
            appliesToShipping: true,
            priority: true,
            createdAt: true,
         },
         orderBy: [{ priority: SORT_ASCENDING }, { createdAt: SORT_ASCENDING }],
         take,
      }),
   columns: [
      { header: runtimeT('headerLine51'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine52'),
         value: (row) => row.title,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine53'),
         value: (row) => row.rate * PERCENT_SCALE,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine54'),
         value: (row) =>
            row.isActive
               ? runtimeT('messageLine54')
               : runtimeT('messageLine54_2'),
      },
      {
         header: runtimeT('headerLine56'),
         value: (row) =>
            row.appliesToShipping
               ? runtimeT('messageLine57')
               : runtimeT('messageLine57_2'),
      },
      {
         header: runtimeT('headerLine59'),
         value: (row) => row.priority,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine61'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
