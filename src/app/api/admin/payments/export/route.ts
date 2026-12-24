import { createExportRoute } from '@/lib/admin/export'
import {
   buildPaymentWhere,
   getPaymentBy,
   parsePaymentsQuery,
} from '@/lib/admin/payments'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const PAYMENTS = 'payments' as const
const PAYMENTS_EXPORT = 'payments-export' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_payments_export_route' as const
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
   createdAt: Date
   isSuccessful: boolean
   order: { number: number }
}
export const GET = createExportRoute<
   ReturnType<typeof parsePaymentsQuery>,
   Row
>({
   section: PAYMENTS,
   rateKey: PAYMENTS_EXPORT,
   filenameBase: PAYMENTS,
   sheetName: runtimeT('sheetNameLine26'),
   sensitive: true,
   parse: parsePaymentsQuery,
   count: (query) => prisma.payment.count({ where: buildPaymentWhere(query) }),
   fetch: (query, take) =>
      prisma.payment.findMany({
         where: buildPaymentWhere(query),
         select: {
            id: true,
            number: true,
            status: true,
            payable: true,
            createdAt: true,
            isSuccessful: true,
            order: { select: { number: true } },
         },
         orderBy: getPaymentBy(query.sort),
         take,
      }),
   columns: [
      { header: runtimeT('headerLine46'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine47'),
         value: (row) => row.number,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine49'),
         value: (row) => row.order.number,
         kind: NUMBER,
      },
      { header: runtimeT('headerLine53'), value: (row) => row.status },
      {
         header: runtimeT('headerLine54'),
         value: (row) =>
            row.isSuccessful
               ? runtimeT('messageLine54')
               : runtimeT('messageLine54_2'),
      },
      {
         header: runtimeT('headerLine55'),
         value: (row) => row.payable,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine57'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
