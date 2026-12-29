import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_80 = 80
const MAX_PRIORITY_10000 = 10_000
const CONTRACT_TAX_RATES = 'tax-rates' as const
const WRITE_ACCESS = 'write' as const
const SORT_ASCENDING = 'asc' as const
const CODE_ADMIN_TAX_RATES_GET = '[ADMIN_TAX_RATES_GET]' as const
const CODE_TAX_RATES_READ_FAILED = 'TAX_RATES_READ_FAILED' as const
const CODE_INVALID_TAX_RATE = 'INVALID_TAX_RATE' as const
const CODE_ADMIN_TAX_RATES_POST = '[ADMIN_TAX_RATES_POST]' as const
const CODE_TAX_RATE_SAVE_FAILED = 'TAX_RATE_SAVE_FAILED' as const
const AUDIT_ACTION_TAX_RATE_CREATE = 'TAX_RATE_CREATE' as const
const AUDIT_ENTITY_TAX_RATE = 'TaxRate' as const

/* `rate` is a fraction, not a percentage: 0.15 is 15%. Bounded at 1 so a
   mistyped `15` cannot become a 1500% tax. */
const taxRateSchema = z.object({
   title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_80),
   rate: z.number().min(0).max(1),
   appliesToShipping: z.boolean().default(true),
   isActive: z.boolean().default(true),
   priority: z.number().int().min(0).max(MAX_PRIORITY_10000).default(0),
})

/* Returns the actor (not just a boolean) so mutations can name who made
   them in the audit trail; read-only callers just test it for truthiness. */
async function adminActor(req: Request) {
   return requirePermission(req, CONTRACT_TAX_RATES, WRITE_ACCESS)
}

export async function GET(req: Request) {
   if (!(await adminActor(req))) return forbidden()

   try {
      const rates = await prisma.taxRate.findMany({
         orderBy: [{ priority: SORT_ASCENDING }, { createdAt: SORT_ASCENDING }],
      })
      return NextResponse.json(rates, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error(CODE_ADMIN_TAX_RATES_GET, error)
      return NextResponse.json(
         { message: CODE_TAX_RATES_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await adminActor(req)
   if (!actor) return forbidden()

   try {
      const input = taxRateSchema.parse(await req.json())
      /* A tax rate changes what every customer pays, so the row and its
         audit entry commit in one transaction. */
      const rate = await prisma.$transaction(async (tx) => {
         const created = await tx.taxRate.create({ data: input })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: AUDIT_ACTION_TAX_RATE_CREATE,
            entityType: AUDIT_ENTITY_TAX_RATE,
            entityId: created.id,
            metadata: {
               after: {
                  title: created.title ?? input.title,
                  rate: created.rate ?? input.rate,
                  appliesToShipping:
                     created.appliesToShipping ?? input.appliesToShipping,
                  isActive: created.isActive ?? input.isActive,
                  priority: created.priority ?? input.priority,
               },
            },
         })
         return created
      })
      return NextResponse.json(rate, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_TAX_RATE },
            { status: 400 }
         )
      }
      console.error(CODE_ADMIN_TAX_RATES_POST, error)
      return NextResponse.json(
         { message: CODE_TAX_RATE_SAVE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
