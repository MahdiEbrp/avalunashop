import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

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
   q: params.q?.trim().slice(0, 100),
   status:
      params.status === 'active' || params.status === 'inactive'
         ? params.status
         : undefined,
   type: shippingTypes[params.type as keyof typeof shippingTypes],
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
   ...(query.type ? { type: query.type } : {}),
})
export const GET = createExportRoute<ReturnType<typeof parse>, ShippingRow>({
   section: 'shipping-methods',
   rateKey: 'shipping-methods-export',
   filenameBase: 'shipping-methods',
   sheetName: 'ارسال',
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
         orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'نام', value: (row) => row.title, kind: 'text' },
      { header: 'کد', value: (row) => row.code, kind: 'text' },
      { header: 'نوع', value: (row) => row.type, kind: 'text' },
      { header: 'مبلغ (تومان)', value: (row) => row.amount, kind: 'number' },
      { header: 'وضعیت', value: (row) => (row.isActive ? 'فعال' : 'غیرفعال') },
      {
         header: 'استان‌های مجاز',
         value: (row) => row.allowedProvinceIds.join('، '),
      },
      {
         header: 'شهرهای مجاز',
         value: (row) =>
            [...row.allowedCityIds, ...row.allowedCities].join('، '),
      },
      {
         header: 'تاریخ ایجاد (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
