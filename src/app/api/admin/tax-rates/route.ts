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

/* `rate` is a fraction, not a percentage: 0.15 is 15%. Bounded at 1 so a
   mistyped `15` cannot become a 1500% tax. */
const taxRateSchema = z.object({
   title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_80),
   rate: z.number().min(0).max(1),
   appliesToShipping: z.boolean().default(true),
   isActive: z.boolean().default(true),
   priority: z.number().int().min(0).max(MAX_PRIORITY_10000).default(0),
})

async function isAdmin(req: Request) {
   return Boolean(
      await requirePermission(req, CONTRACT_TAX_RATES, WRITE_ACCESS)
   )
}

export async function GET(req: Request) {
   if (!(await isAdmin(req))) return forbidden()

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
   if (!(await isAdmin(req))) return forbidden()

   try {
      const input = taxRateSchema.parse(await req.json())
      const rate = await prisma.taxRate.create({ data: input })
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
