import { createExportRoute } from '@/lib/admin/export'
import {
   buildPaymentWhere,
   getPaymentBy,
   parsePaymentsQuery,
} from '@/lib/admin/payments'
import prisma from '@/lib/prisma'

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
   section: 'payments',
   rateKey: 'payments-export',
   filenameBase: 'payments',
   sheetName: 'پرداخت‌ها',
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
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'شماره پرداخت', value: (row) => row.number, kind: 'number' },
      {
         header: 'شماره سفارش',
         value: (row) => row.order.number,
         kind: 'number',
      },
      { header: 'وضعیت', value: (row) => row.status },
      { header: 'موفق', value: (row) => (row.isSuccessful ? 'بله' : 'خیر') },
      { header: 'مبلغ (تومان)', value: (row) => row.payable, kind: 'number' },
      {
         header: 'تاریخ ثبت (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
