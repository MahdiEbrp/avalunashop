import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { buildTicketWhere, parseTicketQuery } from '@/lib/tickets'

export const runtime = 'nodejs'
interface Row {
   id: string
   number: number
   subject: string
   status: string
   priority: string
   customer: { name: string | null; email: string | null; phone: string | null }
   createdAt: Date
   lastMessageAt: Date
}
export const GET = createExportRoute<ReturnType<typeof parseTicketQuery>, Row>({
   section: 'tickets',
   rateKey: 'tickets-export',
   filenameBase: 'tickets',
   sheetName: 'تیکت‌ها',
   sensitive: true,
   parse: parseTicketQuery,
   count: (query) => prisma.ticket.count({ where: buildTicketWhere(query) }),
   fetch: (query, take) =>
      prisma.ticket.findMany({
         where: buildTicketWhere(query),
         select: {
            id: true,
            number: true,
            subject: true,
            status: true,
            priority: true,
            customer: { select: { name: true, email: true, phone: true } },
            createdAt: true,
            lastMessageAt: true,
         },
         orderBy: [{ priority: 'desc' }, { lastMessageAt: 'desc' }],
         take,
      }),
   columns: [
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'شماره', value: (row) => row.number, kind: 'number' },
      { header: 'موضوع', value: (row) => row.subject, kind: 'text' },
      {
         header: 'مشتری',
         value: (row) =>
            row.customer.name ?? row.customer.email ?? row.customer.phone,
      },
      { header: 'وضعیت', value: (row) => row.status },
      { header: 'اولویت', value: (row) => row.priority },
      {
         header: 'تاریخ ایجاد (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
      {
         header: 'آخرین پیام (شمسی)',
         value: (row) => row.lastMessageAt,
         kind: 'date',
      },
   ],
})
