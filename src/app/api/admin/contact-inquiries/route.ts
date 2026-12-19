import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'

export async function GET(req: Request) {
   if (!(await requirePermission(req, 'contact-inquiries', 'read')))
      return forbidden()
   const url = new URL(req.url)
   const raw = Number(url.searchParams.get('page') ?? 1)
   const requested = Number.isSafeInteger(raw) && raw > 0 ? raw : 1
   const pageSize = 25
   const total = await prisma.contactInquiry.count()
   const pages = Math.max(1, Math.ceil(total / pageSize))
   const page = Math.min(requested, pages)
   const inquiries = await prisma.contactInquiry.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
   })
   return NextResponse.json({ inquiries, total, page, pageSize })
}
