import { auditActorRole, recordAudit } from '@/lib/audit'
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
const MIN_PROMO_CODE_LENGTH = 3
const MAX_PROMO_CODE_LENGTH = 40
const MAX_DESCRIPTION_240 = 240
const PERCENT_SCALE_100 = 100
const MAX_STOCK_1000000 = 1_000_000
const MAX_MAX_USES_PER_USER_1000 = 1000
const CONTRACT_DISCOUNTCODEENDAFTERSTART = 'discountCodeEndAfterStart' as const
const DATE_ENDDATE_FORMAT = 'endDate' as const
const CONTRACT_CODES = 'codes' as const
const WRITE_ACCESS = 'write' as const
const CODE_INVALID_DISCOUNT_CODE = 'INVALID_DISCOUNT_CODE' as const
const SORT_DESCENDING = 'desc' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_ADMIN_DISCOUNT_CODES_GET = '[ADMIN_DISCOUNT_CODES_GET]' as const
const CODE_DISCOUNT_CODES_READ_FAILED = 'DISCOUNT_CODES_READ_FAILED' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_DISCOUNT_CODE_ALREADY_EXISTS =
   'DISCOUNT_CODE_ALREADY_EXISTS' as const
const CODE_ADMIN_DISCOUNT_CODES_POST = '[ADMIN_DISCOUNT_CODES_POST]' as const
const CODE_DISCOUNT_CODE_CREATE_FAILED = 'DISCOUNT_CODE_CREATE_FAILED' as const
const ACTION_DISCOUNT_CODE_CREATE = 'DISCOUNT_CODE_CREATE' as const
const ENTITY_DISCOUNT_CODE = 'DiscountCode' as const

const apiT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_API,
})

const codeSchema = z
   .string()
   .trim()
   .min(MIN_PROMO_CODE_LENGTH)
   .max(MAX_PROMO_CODE_LENGTH)
   .regex(/^[A-Z0-9_-]+$/)

const createSchema = z
   .object({
      code: z
         .string()
         .trim()
         .min(MIN_PROMO_CODE_LENGTH)
         .max(MAX_PROMO_CODE_LENGTH)
         .transform((value) => value.toUpperCase())
         .pipe(codeSchema),
      description: z
         .string()
         .trim()
         .max(MAX_DESCRIPTION_240)
         .optional()
         .nullable(),
      percent: z.number().int().min(1).max(PERCENT_SCALE_100),
      stock: z.number().int().min(0).max(MAX_STOCK_1000000),
      maxDiscountAmount: z.number().int().positive().max(MAX_TOMAN),
      /* Optional so the admin panel can save a code before the operator thinks
         about floors and caps; the defaults are the safe ones (no floor, one
         redemption per customer). */
      minOrderAmount: z.number().int().min(0).max(MAX_TOMAN).optional(),
      maxUsesPerUser: z
         .number()
         .int()
         .min(0)
         .max(MAX_MAX_USES_PER_USER_1000)
         .optional(),
      startDate: z.iso.datetime().transform((value) => new Date(value)),
      endDate: z.iso.datetime().transform((value) => new Date(value)),
   })
   .refine((value) => value.endDate > value.startDate, {
      message: apiT(CONTRACT_DISCOUNTCODEENDAFTERSTART),
      path: [DATE_ENDDATE_FORMAT],
   })

async function authorized(req: Request) {
   return Boolean(await requirePermission(req, CONTRACT_CODES, WRITE_ACCESS))
}

function invalidBody() {
   return NextResponse.json(
      { message: CODE_INVALID_DISCOUNT_CODE },
      { status: 400 }
   )
}

export async function GET(req: Request) {
   if (!(await authorized(req))) {
      return forbidden()
   }

   try {
      const codes = await prisma.discountCode.findMany({
         orderBy: { createdAt: SORT_DESCENDING },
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
            _count: { select: { order: true } },
         },
      })

      return NextResponse.json(codes, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER },
      })
   } catch (error) {
      console.error(CODE_ADMIN_DISCOUNT_CODES_GET, error)
      return NextResponse.json(
         { message: CODE_DISCOUNT_CODES_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, CONTRACT_CODES, WRITE_ACCESS)
   if (!actor) {
      return forbidden()
   }

   try {
      const input = createSchema.parse(await req.json())

      /* Create and audit commit together; a duplicate code still surfaces as
         P2002 from inside the transaction, so the 409 mapping below is
         unchanged. */
      const code = await prisma.$transaction(async (tx) => {
         const created = await tx.discountCode.create({
            data: {
               code: input.code,
               description: input.description ?? null,
               percent: input.percent,
               stock: input.stock,
               maxDiscountAmount: input.maxDiscountAmount,
               ...(input.minOrderAmount === undefined
                  ? {}
                  : { minOrderAmount: input.minOrderAmount }),
               ...(input.maxUsesPerUser === undefined
                  ? {}
                  : { maxUsesPerUser: input.maxUsesPerUser }),
               startDate: input.startDate,
               endDate: input.endDate,
            },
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

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_DISCOUNT_CODE_CREATE,
            entityType: ENTITY_DISCOUNT_CODE,
            entityId: created.id,
            /* The terms the code was issued on: a discount is money off, so
               the trail keeps the snapshot even after the row is edited. */
            metadata: {
               after: {
                  code: created.code,
                  description: created.description ?? null,
                  percent: created.percent ?? null,
                  stock: created.stock ?? null,
                  maxDiscountAmount: created.maxDiscountAmount ?? null,
                  minOrderAmount: created.minOrderAmount ?? null,
                  maxUsesPerUser: created.maxUsesPerUser ?? null,
                  startDate: created.startDate?.toISOString() ?? null,
                  endDate: created.endDate?.toISOString() ?? null,
               },
            },
         })

         return created
      })

      return NextResponse.json(code, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError)
         return invalidBody()
      if (
         typeof error === 'object' &&
         error !== null &&
         CONTRACT_CODE in error &&
         error.code === CONTRACT_P2002
      ) {
         return NextResponse.json(
            { message: CODE_DISCOUNT_CODE_ALREADY_EXISTS },
            { status: 409 }
         )
      }
      console.error(CODE_ADMIN_DISCOUNT_CODES_POST, error)
      return NextResponse.json(
         { message: CODE_DISCOUNT_CODE_CREATE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
