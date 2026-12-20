import { readAddressSnapshot } from '@/lib/address-snapshot'
import { createExportRoute } from '@/lib/admin/export'
import {
   buildOrderWhere,
   getOrderBy,
   parseOrdersQuery,
} from '@/lib/admin/orders'
import prisma from '@/lib/prisma'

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
   section: 'orders',
   rateKey: 'orders-export',
   filenameBase: 'orders',
   sheetName: 'سفارش‌ها',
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
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'شماره سفارش', value: (row) => row.number, kind: 'number' },
      { header: 'مشتری', value: (row) => row.user.name },
      { header: 'تلفن مشتری', value: (row) => row.user.phone, kind: 'text' },
      { header: 'وضعیت', value: (row) => row.status },
      { header: 'مبلغ (تومان)', value: (row) => row.payable, kind: 'number' },
      { header: 'پرداخت‌شده', value: (row) => (row.isPaid ? 'بله' : 'خیر') },
      {
         header: 'شهر ارسال',
         value: (row) => address(row)?.city ?? row.address?.city,
      },
      {
         header: 'آدرس کامل ارسال',
         value: (row) => address(row)?.address ?? row.address?.address,
      },
      {
         header: 'کد پستی',
         value: (row) => address(row)?.postalCode ?? row.address?.postalCode,
         kind: 'text',
      },
      {
         header: 'تلفن تحویل‌گیرنده',
         value: (row) => address(row)?.phone ?? row.address?.phone,
         kind: 'text',
      },
      {
         header: 'تاریخ ثبت (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
