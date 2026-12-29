import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_80 = 80
const MAX_PRIORITY_10000 = 10_000
const CODE_EMPTY_PATCH = 'EMPTY_PATCH' as const
const CONTRACT_TAX_RATES = 'tax-rates' as const
const WRITE_ACCESS = 'write' as const
const CODE_TAX_RATE_NOT_FOUND = 'TAX_RATE_NOT_FOUND' as const
const CODE_INVALID_TAX_RATE = 'INVALID_TAX_RATE' as const
const CODE_ADMIN_TAX_RATE_PATCH = '[ADMIN_TAX_RATE_PATCH]' as const
const CODE_TAX_RATE_SAVE_FAILED = 'TAX_RATE_SAVE_FAILED' as const
const CODE_ADMIN_TAX_RATE_DELETE = '[ADMIN_TAX_RATE_DELETE]' as const
const CODE_TAX_RATE_DELETE_FAILED = 'TAX_RATE_DELETE_FAILED' as const

const patchSchema = z
   .object({
      title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_80).optional(),
      rate: z.number().min(0).max(1).optional(),
      appliesToShipping: z.boolean().optional(),
      isActive: z.boolean().optional(),
      priority: z.number().int().min(0).max(MAX_PRIORITY_10000).optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: CODE_EMPTY_PATCH,
   })

interface Context {
   params: Promise<{ taxRateId: string }>
}

/* Returns the actor (not just a boolean) so mutations can name who made
   them in the audit trail. */
async function adminActor(req: Request) {
   return requirePermission(req, CONTRACT_TAX_RATES, WRITE_ACCESS)
}

/* The tax-rate columns the audit trail records. */
const AUDITABLE_TAX_RATE_FIELDS = [
   'title',
   'rate',
   'appliesToShipping',
   'isActive',
   'priority',
] as const

function taxRateSnapshot(
   row: Record<string, unknown>
): Record<string, unknown> {
   const picked: Record<string, unknown> = {}
   for (const field of AUDITABLE_TAX_RATE_FIELDS)
      picked[field] = row[field] ?? null
   return picked
}

async function PATCHImpl(req: Request, { params }: Context) {
   const actor = await adminActor(req)
   if (!actor) return forbidden()
   const { taxRateId } = await params

   try {
      const input = patchSchema.parse(await req.json())
      const current = await prisma.taxRate.findUnique({
         where: { id: taxRateId },
      })
      if (!current)
         return NextResponse.json(
            { message: CODE_TAX_RATE_NOT_FOUND },
            { status: 404 }
         )

      /* Diff against the row as read plus exactly the fields being written;
         a save that changes nothing writes no audit row. */
      const before = taxRateSnapshot(current)
      const changes = diffFields(before, { ...before, ...input })
      const rate = await prisma.$transaction(async (tx) => {
         const updated = await tx.taxRate.update({
            where: { id: taxRateId },
            data: input,
         })
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: 'TAX_RATE_UPDATE',
               entityType: 'TaxRate',
               entityId: taxRateId,
               changes,
            })
         }
         return updated
      })
      return NextResponse.json(rate)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_TAX_RATE },
            { status: 400 }
         )
      }
      console.error(CODE_ADMIN_TAX_RATE_PATCH, error)
      return NextResponse.json(
         { message: CODE_TAX_RATE_SAVE_FAILED },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, { params }: Context) {
   const actor = await adminActor(req)
   if (!actor) return forbidden()
   const { taxRateId } = await params

   try {
      const existing = await prisma.taxRate.findUnique({
         where: { id: taxRateId },
      })
      if (!existing)
         return NextResponse.json(
            { message: CODE_TAX_RATE_NOT_FOUND },
            { status: 404 }
         )

      /* Soft disable, for the same reason shipping uses one: a rate that once
         applied to an order must stay readable for that order's history.
         Disabling an already-disabled rate is a no-op and writes no audit
         row; otherwise the snapshot records what was switched off. */
      const rate = await prisma.$transaction(async (tx) => {
         const updated = await tx.taxRate.update({
            where: { id: taxRateId },
            data: { isActive: false },
         })
         if (existing.isActive) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: 'TAX_RATE_DELETE',
               entityType: 'TaxRate',
               entityId: taxRateId,
               metadata: {
                  softDelete: true,
                  before: taxRateSnapshot(existing),
               },
            })
         }
         return updated
      })
      return NextResponse.json({ deleted: true, rate })
   } catch (error) {
      console.error(CODE_ADMIN_TAX_RATE_DELETE, error)
      return NextResponse.json(
         { message: CODE_TAX_RATE_DELETE_FAILED },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
