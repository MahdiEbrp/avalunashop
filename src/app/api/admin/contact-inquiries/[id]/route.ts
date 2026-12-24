import { rolesOf } from '@/lib/admin-scope'
import { recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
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

const CONTRACT_OPEN = 'OPEN' as const
const CODE_IN_PROGRESS = 'IN_PROGRESS' as const
const CONTRACT_CLOSED = 'CLOSED' as const
const CONTRACT_CONTACT_INQUIRIES = 'contact-inquiries' as const
const WRITE_ACCESS = 'write' as const
const CONTRACT_ADMIN_CONTACT_INQUIRIES = 'admin-contact-inquiries' as const
const CONTRACT_STATUS = 'status' as const
const USER_ID_HEADER = 'X-USER-ID' as const
const EMAIL_ADDRESS_SEPARATOR = ',' as const
const CODE_CONTACT_INQUIRY_STATUS_CHANGE =
   'CONTACT_INQUIRY_STATUS_CHANGE' as const
const CONTRACT_CONTACTINQUIRY = 'ContactInquiry' as const
const CODE_NOT_FOUND = 'NOT_FOUND' as const
const CODE_INVALID_STATUS = 'INVALID_STATUS' as const
const CODE_UPDATE_FAILED = 'UPDATE_FAILED' as const

const statusSchema = z.object({
   status: z.enum([CONTRACT_OPEN, CODE_IN_PROGRESS, CONTRACT_CLOSED]),
})

async function PATCHImpl(
   req: Request,
   context: { params: Promise<{ id: string }> }
) {
   if (
      !(await requirePermission(req, CONTRACT_CONTACT_INQUIRIES, WRITE_ACCESS))
   )
      return forbidden()
   const verdict = await consume(
      limitKey(
         CONTRACT_ADMIN_CONTACT_INQUIRIES,
         clientIp(req),
         CONTRACT_STATUS
      ),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)
   try {
      const { id } = await context.params
      const actorId = req.headers.get(USER_ID_HEADER)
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
               actorRole: roles.join(EMAIL_ADDRESS_SEPARATOR),
               action: CODE_CONTACT_INQUIRY_STATUS_CHANGE,
               entityType: CONTRACT_CONTACTINQUIRY,
               entityId: id,
               changes: {
                  status: { from: current.status, to: inquiry.status },
               },
            })
         }
         return inquiry
      })
      if (!updated)
         return NextResponse.json({ message: CODE_NOT_FOUND }, { status: 404 })
      return NextResponse.json({ id: updated.id, status: updated.status })
   } catch (error) {
      if (error instanceof z.ZodError || error instanceof SyntaxError)
         return NextResponse.json(
            { message: CODE_INVALID_STATUS },
            { status: 400 }
         )
      return NextResponse.json({ message: CODE_UPDATE_FAILED }, { status: 500 })
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
