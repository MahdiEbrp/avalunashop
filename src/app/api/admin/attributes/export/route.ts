import {
   buildAttributeWhere,
   getAttributeOrderBy,
   parseAttributesQuery,
} from '@/lib/admin/attributes'
import { createExportRoute } from '@/lib/admin/export'
import { ATTRIBUTE_TYPES } from '@/lib/attributes'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const ATTRIBUTES = 'attributes' as const
const ATTRIBUTES_EXPORT = 'attributes-export' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_attributes_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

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
   section: ATTRIBUTES,
   rateKey: ATTRIBUTES_EXPORT,
   filenameBase: ATTRIBUTES,
   sheetName: runtimeT('sheetNameLine28'),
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
      { header: runtimeT('headerLine50'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine51'),
         value: (row) => row.name,
         kind: TEXT,
      },
      { header: runtimeT('headerLine52'), value: (row) => row.key, kind: TEXT },
      { header: runtimeT('headerLine53'), value: (row) => row.type },
      { header: runtimeT('headerLine54'), value: (row) => row.unit },
      { header: runtimeT('headerLine55'), value: (row) => row.group?.name },
      {
         header: runtimeT('headerLine56'),
         value: (row) =>
            row.isActive
               ? runtimeT('messageLine56')
               : runtimeT('messageLine56_2'),
      },
      {
         header: runtimeT('headerLine57'),
         value: (row) =>
            row.isRequired
               ? runtimeT('messageLine56')
               : runtimeT('messageLine56_2'),
      },
      {
         header: runtimeT('headerLine59'),
         value: (row) => row._count.options,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine64'),
         value: (row) => row._count.values,
         kind: NUMBER,
      },
   ],
})
