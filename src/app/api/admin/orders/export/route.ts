import { readAddressSnapshot } from '@/lib/address-snapshot'
import { createExportRoute } from '@/lib/admin/export'
import {
   buildOrderWhere,
   getOrderBy,
   parseOrdersQuery,
} from '@/lib/admin/orders'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const ORDERS = 'orders' as const
const ORDERS_EXPORT = 'orders-export' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_orders_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   id: string
   number: number
   status: string
   payable: number
   isPaid: boolean
   createdAt: Date
   user: { name: string | null; phone: string | null }
   address: {
      address: string
      city: string
      phone: string
      postalCode: string
   } | null
   shippingAddressSnapshot: unknown
}
const address = (row: Row) => readAddressSnapshot(row.shippingAddressSnapshot)
export const GET = createExportRoute<ReturnType<typeof parseOrdersQuery>, Row>({
   section: ORDERS,
   rateKey: ORDERS_EXPORT,
   filenameBase: ORDERS,
   sheetName: runtimeT('sheetNameLine32'),
   sensitive: true,
   parse: parseOrdersQuery,
   count: (query) => prisma.order.count({ where: buildOrderWhere(query) }),
   fetch: (query, take) =>
      prisma.order.findMany({
         where: buildOrderWhere(query),
         select: {
            id: true,
            number: true,
            status: true,
            payable: true,
            isPaid: true,
            createdAt: true,
            user: { select: { name: true, phone: true } },
            address: {
               select: {
                  address: true,
                  city: true,
                  phone: true,
                  postalCode: true,
               },
            },
            shippingAddressSnapshot: true,
         },
         orderBy: getOrderBy(query.sort),
         take,
      }),
   columns: [
      { header: runtimeT('headerLine61'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine62'),
         value: (row) => row.number,
         kind: NUMBER,
      },
      { header: runtimeT('headerLine63'), value: (row) => row.user.name },
      {
         header: runtimeT('headerLine64'),
         value: (row) => row.user.phone,
         kind: TEXT,
      },
      { header: runtimeT('headerLine65'), value: (row) => row.status },
      {
         header: runtimeT('headerLine66'),
         value: (row) => row.payable,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine67'),
         value: (row) =>
            row.isPaid
               ? runtimeT('messageLine67')
               : runtimeT('messageLine67_2'),
      },
      {
         header: runtimeT('headerLine69'),
         value: (row) => address(row)?.city ?? row.address?.city,
      },
      {
         header: runtimeT('headerLine73'),
         value: (row) => address(row)?.address ?? row.address?.address,
      },
      {
         header: runtimeT('headerLine77'),
         value: (row) => address(row)?.postalCode ?? row.address?.postalCode,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine82'),
         value: (row) => address(row)?.phone ?? row.address?.phone,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine87'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
