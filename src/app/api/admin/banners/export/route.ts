import { buildBannerWhere, parseBannerQuery } from '@/lib/admin/banners'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'

interface BannerExportRow {
   id: string
   label: string
   isActive: boolean
   sortOrder: number
   createdAt: Date
   categories: { title: string }[]
}

export const GET = createExportRoute<
   ReturnType<typeof parseBannerQuery>,
   BannerExportRow
>({
   section: 'banners',
   rateKey: 'banners-export',
   filenameBase: 'banners',
   sheetName: 'بنرها',
   parse: parseBannerQuery,
   count: (query) => prisma.banner.count({ where: buildBannerWhere(query) }),
   fetch: (query, take) =>
      prisma.banner.findMany({
         where: buildBannerWhere(query),
         select: {
            id: true,
            label: true,
            isActive: true,
            sortOrder: true,
            createdAt: true,
            categories: { select: { title: true } },
         },
         orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'عنوان', value: (row) => row.label, kind: 'text' },
      {
         header: 'وضعیت',
         value: (row) => (row.isActive ? 'فعال' : 'غیرفعال'),
      },
      {
         header: 'دسته‌بندی‌ها',
         value: (row) =>
            row.categories.map((category) => category.title).join('، '),
      },
      { header: 'ترتیب', value: (row) => row.sortOrder, kind: 'number' },
      {
         header: 'تاریخ ایجاد (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
