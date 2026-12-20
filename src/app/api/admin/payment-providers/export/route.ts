import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'
interface ProviderRow {
   id: string
   title: string
   code: string | null
   isActive: boolean
   mode: string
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
      ? {
           OR: [
              { title: { contains: query.q, mode: 'insensitive' as const } },
              { code: { contains: query.q, mode: 'insensitive' as const } },
           ],
        }
      : {}),
   ...(query.status ? { isActive: query.status === 'active' } : {}),
})
export const GET = createExportRoute<ReturnType<typeof parse>, ProviderRow>({
   section: 'payment-providers',
   rateKey: 'payment-providers-export',
   filenameBase: 'payment-providers',
   sheetName: 'درگاه‌ها',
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
         orderBy: [{ isActive: 'desc' }, { title: 'asc' }],
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'نام', value: (row) => row.title, kind: 'text' },
      { header: 'نوع', value: (row) => row.code, kind: 'text' },
      { header: 'وضعیت', value: (row) => (row.isActive ? 'فعال' : 'غیرفعال') },
      { header: 'حالت', value: (row) => row.mode, kind: 'text' },
   ],
})
