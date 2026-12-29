import {
   contactInquiryWhere,
   parseContactInquiryStatus,
} from '@/lib/admin/contact-inquiries'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const CONTACT_INQUIRIES = 'contact-inquiries' as const
const CONTACT_INQUIRIES_EXPORT = 'contact-inquiries-export' as const
const SORT_DESCENDING = 'desc' as const
const TEXT = 'text' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_contact_inquiries_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   id: string
   name: string
   email: string | null
   phone: string | null
   subject: string
   message: string
   status: string
   createdAt: Date
}
export const GET = createExportRoute<
   { status: ReturnType<typeof parseContactInquiryStatus> },
   Row
>({
   section: CONTACT_INQUIRIES,
   rateKey: CONTACT_INQUIRIES_EXPORT,
   filenameBase: CONTACT_INQUIRIES,
   sheetName: runtimeT('sheetNameLine19'),
   sensitive: true,
   parse: (params) => ({ status: parseContactInquiryStatus(params) }),
   count: (query) =>
      prisma.contactInquiry.count({
         where: contactInquiryWhere(query.status),
      }),
   fetch: (query, take) =>
      prisma.contactInquiry.findMany({
         where: contactInquiryWhere(query.status),
         select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            subject: true,
            message: true,
            status: true,
            createdAt: true,
         },
         orderBy: [{ createdAt: SORT_DESCENDING }, { id: SORT_DESCENDING }],
         take,
      }),
   columns: [
      { header: runtimeT('headerLine39'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine40'),
         value: (row) => row.name,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine41'),
         value: (row) => row.email,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine42'),
         value: (row) => row.phone,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine43'),
         value: (row) => row.subject,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine44'),
         value: (row) => row.message,
         kind: TEXT,
      },
      { header: runtimeT('headerLine45'), value: (row) => row.status },
      {
         header: runtimeT('headerLine47'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
