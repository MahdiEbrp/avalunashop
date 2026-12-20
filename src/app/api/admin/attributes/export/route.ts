import {
   buildAttributeWhere,
   getAttributeOrderBy,
   parseAttributesQuery,
} from '@/lib/admin/attributes'
import { createExportRoute } from '@/lib/admin/export'
import { ATTRIBUTE_TYPES } from '@/lib/attributes'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'
interface Row {
   id: string
   name: string
   key: string
   type: string
   unit: string | null
   isActive: boolean
   isRequired: boolean
   group: { name: string } | null
   _count: { options: number; values: number }
}
const parse = (params: Record<string, string>) =>
   parseAttributesQuery(params, ATTRIBUTE_TYPES)
export const GET = createExportRoute<ReturnType<typeof parse>, Row>({
   section: 'attributes',
   rateKey: 'attributes-export',
   filenameBase: 'attributes',
   sheetName: 'ویژگی‌ها',
   parse,
   count: (query) =>
      prisma.attributeDefinition.count({ where: buildAttributeWhere(query) }),
   fetch: (query, take) =>
      prisma.attributeDefinition.findMany({
         where: buildAttributeWhere(query),
         select: {
            id: true,
            name: true,
            key: true,
            type: true,
            unit: true,
            isActive: true,
            isRequired: true,
            group: { select: { name: true } },
            _count: { select: { options: true, values: true } },
         },
         orderBy: getAttributeOrderBy(query.sort),
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'نام', value: (row) => row.name, kind: 'text' },
      { header: 'کلید', value: (row) => row.key, kind: 'text' },
      { header: 'نوع', value: (row) => row.type },
      { header: 'واحد', value: (row) => row.unit },
      { header: 'گروه', value: (row) => row.group?.name },
      { header: 'فعال', value: (row) => (row.isActive ? 'بله' : 'خیر') },
      { header: 'اجباری', value: (row) => (row.isRequired ? 'بله' : 'خیر') },
      {
         header: 'تعداد گزینه‌ها',
         value: (row) => row._count.options,
         kind: 'number',
      },
      {
         header: 'تعداد استفاده',
         value: (row) => row._count.values,
         kind: 'number',
      },
   ],
})
