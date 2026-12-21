import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'

const CONTRACT_CONTACT_INQUIRIES = 'contact-inquiries' as const
const READ_ACCESS = 'read' as const
const CURRENT_PAGE_ARIA = 'page' as const
const SORT_DESCENDING = 'desc' as const

export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_CONTACT_INQUIRIES, READ_ACCESS)))
      return forbidden()
   const url = new URL(req.url)
   const raw = Number(url.searchParams.get(CURRENT_PAGE_ARIA) ?? 1)
   const requested = Number.isSafeInteger(raw) && raw > 0 ? raw : 1
   const pageSize = 25
   const total = await prisma.contactInquiry.count()
   const pages = Math.max(1, Math.ceil(total / pageSize))
   const page = Math.min(requested, pages)
   const inquiries = await prisma.contactInquiry.findMany({
      orderBy: [{ createdAt: SORT_DESCENDING }, { id: SORT_DESCENDING }],
      skip: (page - 1) * pageSize,
      take: pageSize,
   })
   return NextResponse.json({ inquiries, total, page, pageSize })
}
