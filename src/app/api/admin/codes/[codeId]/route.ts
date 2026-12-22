import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { MAX_TOMAN } from '@/lib/money'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_API = 'api' as const
const MAX_DESCRIPTION_240 = 240
const PERCENT_SCALE_100 = 100
const MAX_STOCK_1000000 = 1_000_000
const MAX_MAX_USES_PER_USER_1000 = 1000
const CONTRACT_DISCOUNTCODEMINFIELD = 'discountCodeMinField' as const
const CONTRACT_CODES = 'codes' as const
const WRITE_ACCESS = 'write' as const
const CODE_DISCOUNT_CODE_NOT_FOUND = 'DISCOUNT_CODE_NOT_FOUND' as const
const CODE_INVALID_DISCOUNT_DATE_RANGE = 'INVALID_DISCOUNT_DATE_RANGE' as const
const CODE_INVALID_DISCOUNT_CODE = 'INVALID_DISCOUNT_CODE' as const
const CODE_ADMIN_DISCOUNT_CODE_PATCH = '[ADMIN_DISCOUNT_CODE_PATCH]' as const
const CODE_DISCOUNT_CODE_UPDATE_FAILED = 'DISCOUNT_CODE_UPDATE_FAILED' as const
const STATUS_MISSING = 'missing' as const
const CONTRACT_IN_USE = 'in-use' as const
const CONTRACT_DELETED = 'deleted' as const
const CODE_DISCOUNT_CODE_IN_USE = 'DISCOUNT_CODE_IN_USE' as const
const CODE_ADMIN_DISCOUNT_CODE_DELETE = '[ADMIN_DISCOUNT_CODE_DELETE]' as const
const CODE_DISCOUNT_CODE_DELETE_FAILED = 'DISCOUNT_CODE_DELETE_FAILED' as const

const apiT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_API,
})

interface RouteContext {
   params: Promise<{ codeId: string }>
}

const patchSchema = z
   .object({
      description: z
         .string()
         .trim()
         .max(MAX_DESCRIPTION_240)
         .nullable()
         .optional(),
      percent: z.number().int().min(1).max(PERCENT_SCALE_100).optional(),
      stock: z.number().int().min(0).max(MAX_STOCK_1000000).optional(),
      maxDiscountAmount: z.number().int().positive().max(MAX_TOMAN).optional(),
      minOrderAmount: z.number().int().min(0).max(MAX_TOMAN).optional(),
      maxUsesPerUser: z
         .number()
         .int()
         .min(0)
         .max(MAX_MAX_USES_PER_USER_1000)
         .optional(),
      startDate: z.iso
         .datetime()
         .transform((value) => new Date(value))
         .optional(),
      endDate: z.iso
         .datetime()
         .transform((value) => new Date(value))
         .optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: apiT(CONTRACT_DISCOUNTCODEMINFIELD),
   })

async function authorized(req: Request) {
   return Boolean(await requirePermission(req, CONTRACT_CODES, WRITE_ACCESS))
}

async function PATCHImpl(req: Request, context: RouteContext) {
   if (!(await authorized(req))) {
      return forbidden()
   }

   try {
      const { codeId } = await context.params
      const input = patchSchema.parse(await req.json())
      const current = await prisma.discountCode.findUnique({
         where: { id: codeId },
         select: { id: true, startDate: true, endDate: true },
      })

      if (!current) {
         return NextResponse.json(
            { message: CODE_DISCOUNT_CODE_NOT_FOUND },
            { status: 404 }
         )
      }

      const startDate = input.startDate ?? current.startDate
      const endDate = input.endDate ?? current.endDate
      if (endDate <= startDate) {
         return NextResponse.json(
            { message: CODE_INVALID_DISCOUNT_DATE_RANGE },
            { status: 400 }
         )
      }

      const updated = await prisma.discountCode.update({
         where: { id: codeId },
         data: input,
         select: {
            id: true,
            code: true,
            description: true,
            percent: true,
            stock: true,
            maxDiscountAmount: true,
            minOrderAmount: true,
            maxUsesPerUser: true,
            startDate: true,
            endDate: true,
            createdAt: true,
         },
      })

      return NextResponse.json(updated)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_DISCOUNT_CODE },
            { status: 400 }
         )
      }
      console.error(CODE_ADMIN_DISCOUNT_CODE_PATCH, error)
      return NextResponse.json(
         { message: CODE_DISCOUNT_CODE_UPDATE_FAILED },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   if (!(await authorized(req))) {
      return forbidden()
   }

   try {
      const { codeId } = await context.params
      const deleted = await prisma.$transaction(async (tx) => {
         const existing = await tx.discountCode.findUnique({
            where: { id: codeId },
            select: { id: true },
         })

         if (!existing) return STATUS_MISSING

         const usedByOrders = await tx.order.count({
            where: { discountCodeId: codeId },
         })

         if (usedByOrders > 0) return CONTRACT_IN_USE

         await tx.discountCode.delete({ where: { id: codeId } })
         return CONTRACT_DELETED
      })

      if (deleted === STATUS_MISSING) {
         return NextResponse.json(
            { message: CODE_DISCOUNT_CODE_NOT_FOUND },
            { status: 404 }
         )
      }
      if (deleted === CONTRACT_IN_USE) {
         return NextResponse.json(
            { message: CODE_DISCOUNT_CODE_IN_USE },
            { status: 409 }
         )
      }

      return NextResponse.json({ deleted: true })
   } catch (error) {
      console.error(CODE_ADMIN_DISCOUNT_CODE_DELETE, error)
      return NextResponse.json(
         { message: CODE_DISCOUNT_CODE_DELETE_FAILED },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
