import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const PERCENT_SCALE = 100
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const INSENSITIVE = 'insensitive' as const
const PAYMENT_PROVIDERS = 'payment-providers' as const
const PAYMENT_PROVIDERS_EXPORT = 'payment-providers-export' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const TEXT = 'text' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_payment_providers_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface ProviderRow {
   id: string
   title: string
   code: string | null
   isActive: boolean
   mode: string
}
const parse = (params: Record<string, string>) => ({
   q: params.q?.trim().slice(0, PERCENT_SCALE),
   status:
      params.status === ACTIVE || params.status === INACTIVE
         ? params.status
         : undefined,
})
const where = (query: ReturnType<typeof parse>) => ({
   ...(query.q
      ? {
           OR: [
              { title: { contains: query.q, mode: INSENSITIVE } },
              { code: { contains: query.q, mode: INSENSITIVE } },
           ],
        }
      : {}),
   ...(query.status ? { isActive: query.status === ACTIVE } : {}),
})
export const GET = createExportRoute<ReturnType<typeof parse>, ProviderRow>({
   section: PAYMENT_PROVIDERS,
   rateKey: PAYMENT_PROVIDERS_EXPORT,
   filenameBase: PAYMENT_PROVIDERS,
   sheetName: runtimeT('sheetNameLine34'),
   parse,
   sensitive: true,
   count: (query) => prisma.paymentProvider.count({ where: where(query) }),
   fetch: (query, take) =>
      prisma.paymentProvider.findMany({
         where: where(query),
         select: {
            id: true,
            title: true,
            code: true,
            isActive: true,
            mode: true,
         },
         orderBy: [{ isActive: SORT_DESCENDING }, { title: SORT_ASCENDING }],
         take,
      }),
   columns: [
      { header: runtimeT('headerLine52'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine53'),
         value: (row) => row.title,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine54'),
         value: (row) => row.code,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine55'),
         value: (row) =>
            row.isActive
               ? runtimeT('messageLine55')
               : runtimeT('messageLine55_2'),
      },
      {
         header: runtimeT('headerLine56'),
         value: (row) => row.mode,
         kind: TEXT,
      },
   ],
})
