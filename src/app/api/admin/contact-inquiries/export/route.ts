import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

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
export const GET = createExportRoute<Record<string, never>, Row>({
   section: 'contact-inquiries',
   rateKey: 'contact-inquiries-export',
   filenameBase: 'contact-inquiries',
   sheetName: 'پیام‌های تماس',
   sensitive: true,
   parse: () => ({}),
   count: () => prisma.contactInquiry.count(),
   fetch: (_query, take) =>
      prisma.contactInquiry.findMany({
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
         orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'نام', value: (row) => row.name, kind: 'text' },
      { header: 'ایمیل', value: (row) => row.email, kind: 'text' },
      { header: 'شماره تماس', value: (row) => row.phone, kind: 'text' },
      { header: 'موضوع', value: (row) => row.subject, kind: 'text' },
      { header: 'پیام', value: (row) => row.message, kind: 'text' },
      { header: 'وضعیت', value: (row) => row.status },
      {
         header: 'تاریخ ایجاد (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
