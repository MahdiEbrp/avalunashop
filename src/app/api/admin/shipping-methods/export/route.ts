import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const PERCENT_SCALE = 100
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const INSENSITIVE = 'insensitive' as const
const SHIPPING_METHODS = 'shipping-methods' as const
const SHIPPING_METHODS_EXPORT = 'shipping-methods-export' as const
const SORT_ASCENDING = 'asc' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_shipping_methods_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
const shippingTypes = {
   FlatRate: 'FlatRate',
   Free: 'Free',
   FreeAbove: 'FreeAbove',
   CarrierCalculated: 'CarrierCalculated',
} as const
interface ShippingRow {
   id: string
   title: string
   code: string
   type: string
   amount: number
   isActive: boolean
   allowedCities: string[]
   allowedProvinceIds: string[]
   allowedCityIds: string[]
   createdAt: Date
}
const parse = (params: Record<string, string>) => ({
   q: params.q?.trim().slice(0, PERCENT_SCALE),
   status:
      params.status === ACTIVE || params.status === INACTIVE
         ? params.status
         : undefined,
   type: shippingTypes[params.type as keyof typeof shippingTypes],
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
   ...(query.type ? { type: query.type } : {}),
})
export const GET = createExportRoute<ReturnType<typeof parse>, ShippingRow>({
   section: SHIPPING_METHODS,
   rateKey: SHIPPING_METHODS_EXPORT,
   filenameBase: SHIPPING_METHODS,
   sheetName: runtimeT('sheetNameLine47'),
   parse,
   count: (query) => prisma.shippingMethod.count({ where: where(query) }),
   fetch: (query, take) =>
      prisma.shippingMethod.findMany({
         where: where(query),
         select: {
            id: true,
            title: true,
            code: true,
            type: true,
            amount: true,
            isActive: true,
            allowedCities: true,
            allowedProvinceIds: true,
            allowedCityIds: true,
            createdAt: true,
         },
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { createdAt: SORT_ASCENDING },
         ],
         take,
      }),
   columns: [
      { header: runtimeT('headerLine69'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine70'),
         value: (row) => row.title,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine71'),
         value: (row) => row.code,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine72'),
         value: (row) => row.type,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine73'),
         value: (row) => row.amount,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine74'),
         value: (row) =>
            row.isActive
               ? runtimeT('messageLine74')
               : runtimeT('messageLine74_2'),
      },
      {
         header: runtimeT('headerLine76'),
         value: (row) => row.allowedProvinceIds.join(runtimeT('joinLine77')),
      },
      {
         header: runtimeT('headerLine80'),
         value: (row) =>
            [...row.allowedCityIds, ...row.allowedCities].join(
               runtimeT('joinLine77')
            ),
      },
      {
         header: runtimeT('headerLine85'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
