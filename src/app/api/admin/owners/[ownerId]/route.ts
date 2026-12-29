import { adminOnly } from '@/lib/admin-scope'
import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revokeSubjectSessions } from '@/lib/session-store'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_120 = 120
const HTTP_OK_STATUS = 200
const LIMIT_32 = 32
const USERS = 'users' as const
const WRITE = 'write' as const
const HTTP_FORBIDDEN_STATUS = 403
const FORBIDDEN_2 = 'FORBIDDEN' as const
const HTTP_NOT_FOUND_STATUS = 404
const OWNER_NOT_FOUND = 'OWNER NOT FOUND' as const
const ADMIN = 'admin' as const
const HTTP_BAD_REQUEST_STATUS = 400
const INVALID_OWNER = 'INVALID OWNER' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const HTTP_CONFLICT_STATUS = 409
const EMAIL_OR_PHONE_ALREADY_IN_USE = 'EMAIL OR PHONE ALREADY IN USE' as const
const OWNER_UPDATE_2 = '[OWNER_UPDATE]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const USER_UPDATE = 'USER_UPDATE' as const
const USER = 'User' as const

const schema = z
   .object({
      name: z.string().trim().max(LIMIT_120).nullable(),
      email: z.email().trim().max(HTTP_OK_STATUS),
      phone: z.string().trim().max(LIMIT_32).nullable(),
   })
   .strict()
async function PATCHImpl(
   req: Request,
   { params }: Readonly<{ params: Promise<{ ownerId: string }> }>
) {
   const actor = await requirePermission(req, USERS, WRITE)
   if (!actor) return forbidden()
   const { ownerId } = await params
   if (actor.id !== ownerId)
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, FORBIDDEN_2)
   try {
      const input = schema.parse(await req.json())
      /* Scoped to administrators: `ownerId` arrives from the URL, and without
         the filter a customer id would be accepted here and rewritten. */
      const current = await prisma.user.findFirst({
         where: { id: ownerId, ...adminOnly() },
         select: { name: true, email: true, phone: true },
      })
      if (!current)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, OWNER_NOT_FOUND)
      const email = input.email.toLowerCase()
      const phone = input.phone || null
      if (email !== current.email || phone !== current.phone)
         await revokeSubjectSessions(ADMIN, ownerId)
      /* The profile write and its audit row commit together. Session
         revocation stays outside: it writes to the session backend, which
         cannot join a Prisma transaction, and its before/after placement
         around the write is deliberate. Roles and active state are not
         editable through this route, so this is always a USER_UPDATE. */
      const owner = await prisma.$transaction(async (tx) => {
         const updated = await tx.user.update({
            where: { id: ownerId },
            data: {
               name: input.name || null,
               email,
               phone,
               ...(email === current.email
                  ? {}
                  : {
                       passwordResetHash: null,
                       passwordResetExpiresAt: null,
                       otpHash: null,
                       otpExpiresAt: null,
                       otpAttempts: 0,
                    }),
            },
            select: { id: true, name: true, email: true, phone: true },
         })
         const changes = diffFields(
            {
               name: current.name ?? null,
               email: current.email,
               phone: current.phone,
            },
            { name: input.name || null, email, phone }
         )
         if (changes)
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: USER_UPDATE,
               entityType: USER,
               entityId: ownerId,
               changes,
            })
         return updated
      })
      if (email !== current.email || phone !== current.phone)
         await revokeSubjectSessions(ADMIN, ownerId)
      return NextResponse.json(owner)
   } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError)
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_OWNER)
      if (
         error &&
         typeof error === 'object' &&
         CODE in error &&
         error.code === P2002_2
      )
         return getErrorResponse(
            HTTP_CONFLICT_STATUS,
            EMAIL_OR_PHONE_ALREADY_IN_USE
         )
      console.error(OWNER_UPDATE_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
