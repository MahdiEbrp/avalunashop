import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const STRING_PARAMS_CHANNEL_SMS = 'sms' as const
const EMAIL = 'email' as const
const SETTINGS = 'settings' as const
const NOTIFICATIONS_EXPORT = 'notifications-export' as const
const NOTIFICATIONS = 'notifications' as const
const SORT_DESCENDING = 'desc' as const
const TEXT = 'text' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_notifications_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   id: string
   channel: string
   template: string | null
   createdAt: Date
}
const parse = (params: Record<string, string>) => ({
   channel:
      params.channel === STRING_PARAMS_CHANNEL_SMS || params.channel === EMAIL
         ? params.channel
         : undefined,
})
const where = (query: ReturnType<typeof parse>) => ({
   channel: query.channel || { in: [STRING_PARAMS_CHANNEL_SMS, EMAIL] },
})

/** Captured test messages can contain OTPs: export metadata only, owner-only. */
export const GET = createExportRoute<ReturnType<typeof parse>, Row>({
   section: SETTINGS,
   rateKey: NOTIFICATIONS_EXPORT,
   filenameBase: NOTIFICATIONS,
   sheetName: runtimeT('sheetNameLine26'),
   sensitive: true,
   parse,
   count: (query) => prisma.capturedMessage.count({ where: where(query) }),
   fetch: (query, take) =>
      prisma.capturedMessage.findMany({
         where: where(query),
         select: {
            id: true,
            channel: true,
            template: true,
            createdAt: true,
         },
         orderBy: [{ createdAt: SORT_DESCENDING }, { id: SORT_DESCENDING }],
         take,
      }),
   columns: [
      { header: runtimeT('headerLine43'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine44'),
         value: (row) => row.channel,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine45'),
         value: (row) => row.template,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine47'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
