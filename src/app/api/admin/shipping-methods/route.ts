import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { cities, provinces } from '@/lib/geography'
import { MAX_TOMAN } from '@/lib/money'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PERSIAN_LOCALE = 'fa' as const
const API_CONST_API_T_CREATE_TRANS = 'api' as const
const HYPHEN_SEPARATOR = '-' as const
const DOUBLE_DASH_SEPARATOR = '--' as const
const PAIR_COUNT = 2
const LIMIT_40 = 40
const INVALID_SHIPPING_METHOD_CODE = 'invalidShippingMethodCode' as const
const PERCENT_SCALE = 100
const HTTP_INTERNAL_ERROR_STATUS = 500
const FLAT_RATE = 'FlatRate' as const
const FREE = 'Free' as const
const FREE_ABOVE = 'FreeAbove' as const
const CARRIER_CALCULATED = 'CarrierCalculated' as const
const LIMIT_10000 = 10_000
const LIMIT_31 = 31
const LIMIT_2000 = 2000
const LIMIT_80 = 80
const HTTP_OK_STATUS = 200
const CUSTOM = 'custom' as const
const FREE_ABOVE_2 = 'freeAbove' as const
const FREE_THRESHOLD_REQUIRED_2 = 'FREE_THRESHOLD_REQUIRED' as const
const CARRIER_ID = 'carrierId' as const
const CARRIER_REQUIRED_2 = 'CARRIER_REQUIRED' as const
const CARRIER_NOT_APPLICABLE_2 = 'CARRIER_NOT_APPLICABLE' as const
const SHIPPING_METHODS = 'shipping-methods' as const
const WRITE = 'write' as const
const SORT_ASCENDING = 'asc' as const
const ADMIN_SHIPPING_METHODS_GET_2 = '[ADMIN_SHIPPING_METHODS_GET]' as const
const SHIPPING_METHODS_READ_FAILED_2 = 'SHIPPING_METHODS_READ_FAILED' as const
const FREE_THRESHOLD_NOT_APPLICABLE_2 = 'FREE_THRESHOLD_NOT_APPLICABLE' as const
const INVALID_SHIPPING_METHOD_2 = 'INVALID_SHIPPING_METHOD' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const SHIPPING_METHOD_CODE_EXISTS_2 = 'SHIPPING_METHOD_CODE_EXISTS' as const
const ADMIN_SHIPPING_METHODS_POST_2 = '[ADMIN_SHIPPING_METHODS_POST]' as const
const SHIPPING_METHOD_SAVE_FAILED_2 = 'SHIPPING_METHOD_SAVE_FAILED' as const

const apiT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: API_CONST_API_T_CREATE_TRANS,
})

/* Lowercase letters and digits, single hyphens between them, no leading or
   trailing hyphen. Written without nested quantifiers. */
function isValidMethodCode(code: string) {
   return (
      !code.startsWith(HYPHEN_SEPARATOR) &&
      !code.endsWith(HYPHEN_SEPARATOR) &&
      !code.includes(DOUBLE_DASH_SEPARATOR)
   )
}

const methodSchema = z
   .object({
      code: z
         .string()
         .trim()
         .min(PAIR_COUNT)
         .max(LIMIT_40)
         .regex(/^[a-z0-9-]+$/)
         .refine(isValidMethodCode, apiT(INVALID_SHIPPING_METHOD_CODE)),
      title: z.string().trim().min(PAIR_COUNT).max(PERCENT_SCALE),
      description: z
         .string()
         .trim()
         .max(HTTP_INTERNAL_ERROR_STATUS)
         .optional()
         .nullable(),
      /* `CarrierCalculated` became creatable when the carrier adapters landed:
         before that the type existed in the schema and every row using it was
         unquotable, so the API refused to make one. */
      type: z.enum([FLAT_RATE, FREE, FREE_ABOVE, CARRIER_CALCULATED]),
      amount: z.number().int().min(0).max(MAX_TOMAN),
      freeAbove: z.number().int().min(0).max(MAX_TOMAN).nullable().optional(),
      isActive: z.boolean().default(true),
      sortOrder: z.number().int().min(0).max(LIMIT_10000).default(0),
      allowedProvinceIds: z
         .array(
            z
               .string()
               .refine((id) => provinces.some((entry) => entry.id === id))
         )
         .max(LIMIT_31)
         .optional(),
      allowedCityIds: z
         .array(
            z.string().refine((id) => cities.some((entry) => entry.id === id))
         )
         .max(LIMIT_2000)
         .optional(),
      allowedCities: z
         .array(z.string().trim().min(1).max(LIMIT_80))
         .max(HTTP_OK_STATUS)
         .default([]),
      /* Which carrier prices this method. Only meaningful for
         `CarrierCalculated`, and required for it — a carrier method that names
         no carrier is a row nothing can quote. */
      carrierId: z.string().trim().min(1).max(LIMIT_40).nullable().optional(),
   })
   .superRefine((value, ctx) => {
      if (value.type === FREE_ABOVE && value.freeAbove == null) {
         ctx.addIssue({
            code: CUSTOM,
            path: [FREE_ABOVE_2],
            message: FREE_THRESHOLD_REQUIRED_2,
         })
      }
      if (value.type === CARRIER_CALCULATED && !value.carrierId) {
         ctx.addIssue({
            code: CUSTOM,
            path: [CARRIER_ID],
            message: CARRIER_REQUIRED_2,
         })
      }
      if (value.type !== CARRIER_CALCULATED && value.carrierId) {
         ctx.addIssue({
            code: CUSTOM,
            path: [CARRIER_ID],
            message: CARRIER_NOT_APPLICABLE_2,
         })
      }
   })

/* Returns the actor (not just a boolean) so mutations can name who made
   them in the audit trail; read-only callers just test it for truthiness. */
async function adminActor(req: Request) {
   return requirePermission(req, SHIPPING_METHODS, WRITE)
}

/* The shipping-method columns the audit trail records — amount and
   freeAbove first among equals, since they decide what delivery costs. */
const AUDITABLE_SHIPPING_METHOD_FIELDS = [
   'code',
   'title',
   'description',
   'type',
   'amount',
   'freeAbove',
   'isActive',
   'sortOrder',
   'allowedCities',
   'allowedProvinceIds',
   'allowedCityIds',
   'carrierId',
] as const

function shippingMethodSnapshot(
   row: Record<string, unknown>
): Record<string, unknown> {
   const picked: Record<string, unknown> = {}
   for (const field of AUDITABLE_SHIPPING_METHOD_FIELDS)
      picked[field] = row[field] ?? null
   return picked
}

export async function GET(req: Request) {
   if (!(await adminActor(req))) return forbidden()

   try {
      const methods = await prisma.shippingMethod.findMany({
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { createdAt: SORT_ASCENDING },
         ],
         include: {
            carrier: {
               select: {
                  id: true,
                  code: true,
                  title: true,
                  isActive: true,
                  mode: true,
               },
            },
            _count: { select: { orders: true } },
         },
      })
      return NextResponse.json(methods, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error(ADMIN_SHIPPING_METHODS_GET_2, error)
      return NextResponse.json(
         { message: SHIPPING_METHODS_READ_FAILED_2 },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await adminActor(req)
   if (!actor) return forbidden()

   try {
      const input = methodSchema.parse(await req.json())
      if (input.type !== FREE_ABOVE && input.freeAbove != null) {
         return NextResponse.json(
            { message: FREE_THRESHOLD_NOT_APPLICABLE_2 },
            { status: 400 }
         )
      }

      /* A carrier method's price is whatever the adapter quotes at checkout;
         the stored `amount` is ignored for that type and is written as zero so
         nobody reading the row mistakes it for a quote. */
      const data = {
         ...input,
         carrierId: input.type === CARRIER_CALCULATED ? input.carrierId : null,
         amount:
            input.type === FREE || input.type === CARRIER_CALCULATED
               ? 0
               : input.amount,
         /* Absent, `null` and a blank string all mean "this method has no
            description", and the column stores `null` for that rather than an
            empty string. */
         description: input.description || null,
         freeAbove: input.type === FREE_ABOVE ? input.freeAbove : null,
         allowedCities: [
            ...new Set(
               input.allowedCities.map((city) => city.trim()).filter(Boolean)
            ),
         ],
      }
      /* A shipping fee changes what every customer pays, so the row and its
         audit entry commit in one transaction. A duplicate code (P2002)
         still propagates out of the transaction to the handler below. */
      const method = await prisma.$transaction(async (tx) => {
         const created = await tx.shippingMethod.create({ data })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: 'SHIPPING_METHOD_CREATE',
            entityType: 'ShippingMethod',
            entityId: created.id,
            metadata: {
               after: shippingMethodSnapshot({ ...data, ...created }),
            },
         })
         return created
      })
      return NextResponse.json(method, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_SHIPPING_METHOD_2 },
            { status: 400 }
         )
      }
      if (
         error &&
         typeof error === 'object' &&
         CODE in error &&
         error.code === P2002_2
      ) {
         return NextResponse.json(
            { message: SHIPPING_METHOD_CODE_EXISTS_2 },
            { status: 409 }
         )
      }
      console.error(ADMIN_SHIPPING_METHODS_POST_2, error)
      return NextResponse.json(
         { message: SHIPPING_METHOD_SAVE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
