import { rolesOf } from '@/lib/admin-scope'
import { recordAudit } from '@/lib/audit'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const statusSchema = z.object({
   status: z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']),
})

export async function PATCH(
   req: Request,
   context: { params: Promise<{ id: string }> }
) {
   if (!(await requirePermission(req, 'contact-inquiries', 'write')))
      return forbidden()
   const verdict = await consume(
      limitKey('admin-contact-inquiries', clientIp(req), 'status'),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)
   try {
      const { id } = await context.params
      const actorId = req.headers.get('X-USER-ID')
      if (!actorId) return forbidden()
      const { status } = statusSchema.parse(await req.json())
      const roles = await rolesOf(actorId)
      const updated = await prisma.$transaction(async (tx) => {
         const current = await tx.contactInquiry.findUnique({
            where: { id },
            select: { status: true },
         })
         if (!current) return null
         const inquiry = await tx.contactInquiry.update({
            where: { id },
            data: { status },
         })
         if (current.status !== inquiry.status) {
            await recordAudit(tx, {
               actorId,
               actorRole: roles.join(','),
               action: 'CONTACT_INQUIRY_STATUS_CHANGE',
               entityType: 'ContactInquiry',
               entityId: id,
               changes: {
                  status: { from: current.status, to: inquiry.status },
               },
            })
         }
         return inquiry
      })
      if (!updated)
         return NextResponse.json({ message: 'NOT_FOUND' }, { status: 404 })
      return NextResponse.json({ id: updated.id, status: updated.status })
   } catch (error) {
      if (error instanceof z.ZodError || error instanceof SyntaxError)
         return NextResponse.json(
            { message: 'INVALID_STATUS' },
            { status: 400 }
         )
      return NextResponse.json({ message: 'UPDATE_FAILED' }, { status: 500 })
   }
}
