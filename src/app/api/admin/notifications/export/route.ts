import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'
interface Row {
   id: string
   channel: string
   template: string | null
   createdAt: Date
}
const parse = (params: Record<string, string>) => ({
   channel:
      params.channel === 'sms' || params.channel === 'email'
         ? params.channel
         : undefined,
})
const where = (query: ReturnType<typeof parse>) => ({
   channel: query.channel || { in: ['sms', 'email'] },
})

/** Captured test messages can contain OTPs: export metadata only, owner-only. */
export const GET = createExportRoute<ReturnType<typeof parse>, Row>({
   section: 'settings',
   rateKey: 'notifications-export',
   filenameBase: 'notifications',
   sheetName: 'اعلان‌ها',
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
         orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'کانال', value: (row) => row.channel, kind: 'text' },
      { header: 'قالب', value: (row) => row.template, kind: 'text' },
      {
         header: 'تاریخ ثبت (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
