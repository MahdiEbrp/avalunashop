import { buildBannerWhere, parseBannerQuery } from '@/lib/admin/banners'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const BANNERS = 'banners' as const
const BANNERS_EXPORT = 'banners-export' as const
const SORT_ASCENDING = 'asc' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_banners_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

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
   section: BANNERS,
   rateKey: BANNERS_EXPORT,
   filenameBase: BANNERS,
   sheetName: runtimeT('sheetNameLine23'),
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
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { createdAt: SORT_ASCENDING },
            { id: SORT_ASCENDING },
         ],
         take,
      }),
   columns: [
      { header: runtimeT('headerLine41'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine42'),
         value: (row) => row.label,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine44'),
         value: (row) =>
            row.isActive
               ? runtimeT('messageLine45')
               : runtimeT('messageLine45_2'),
      },
      {
         header: runtimeT('headerLine48'),
         value: (row) =>
            row.categories
               .map((category) => category.title)
               .join(runtimeT('joinLine50')),
      },
      {
         header: runtimeT('headerLine52'),
         value: (row) => row.sortOrder,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine54'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
