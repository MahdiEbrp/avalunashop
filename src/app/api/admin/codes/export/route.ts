import {
   buildCodeWhere,
   getCodeOrderBy,
   parseCodesQuery,
} from '@/lib/admin/codes'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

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
   section: 'codes',
   rateKey: 'codes-export',
   filenameBase: 'codes',
   sheetName: 'کدهای تخفیف',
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
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'کد', value: (row) => row.code, kind: 'text' },
      { header: 'توضیحات', value: (row) => row.description },
      { header: 'درصد تخفیف', value: (row) => row.percent, kind: 'number' },
      { header: 'موجودی', value: (row) => row.stock, kind: 'number' },
      {
         header: 'سقف تخفیف',
         value: (row) => row.maxDiscountAmount,
         kind: 'number',
      },
      {
         header: 'حداقل خرید',
         value: (row) => row.minOrderAmount,
         kind: 'number',
      },
      { header: 'شروع (شمسی)', value: (row) => row.startDate, kind: 'date' },
      { header: 'پایان (شمسی)', value: (row) => row.endDate, kind: 'date' },
   ],
})
