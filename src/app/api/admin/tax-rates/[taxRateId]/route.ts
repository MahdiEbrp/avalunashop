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

async function isAdmin(req: Request) {
   return Boolean(
      await requirePermission(req, CONTRACT_TAX_RATES, WRITE_ACCESS)
   )
}

async function PATCHImpl(req: Request, { params }: Context) {
   if (!(await isAdmin(req))) return forbidden()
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

      const rate = await prisma.taxRate.update({
         where: { id: taxRateId },
         data: input,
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
   if (!(await isAdmin(req))) return forbidden()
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
         applied to an order must stay readable for that order's history. */
      const rate = await prisma.taxRate.update({
         where: { id: taxRateId },
         data: { isActive: false },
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
