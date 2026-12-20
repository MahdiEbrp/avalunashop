import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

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
   q: params.q?.trim().slice(0, 100),
   status:
      params.status === 'active' || params.status === 'inactive'
         ? params.status
         : undefined,
})
const where = (query: ReturnType<typeof parse>) => ({
   ...(query.q
      ? { title: { contains: query.q, mode: 'insensitive' as const } }
      : {}),
   ...(query.status ? { isActive: query.status === 'active' } : {}),
})
export const GET = createExportRoute<ReturnType<typeof parse>, TaxRow>({
   section: 'tax-rates',
   rateKey: 'tax-rates-export',
   filenameBase: 'tax-rates',
   sheetName: 'مالیات',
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
         orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'عنوان', value: (row) => row.title, kind: 'text' },
      { header: 'نرخ (درصد)', value: (row) => row.rate * 100, kind: 'number' },
      { header: 'وضعیت', value: (row) => (row.isActive ? 'فعال' : 'غیرفعال') },
      {
         header: 'مشمول ارسال',
         value: (row) => (row.appliesToShipping ? 'بله' : 'خیر'),
      },
      { header: 'اولویت', value: (row) => row.priority, kind: 'number' },
      {
         header: 'تاریخ ایجاد (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
