import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { cities, provinces } from '@/lib/geography'
import { MAX_TOMAN } from '@/lib/money'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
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
const LIMIT_10000 = 10_000
const LIMIT_31 = 31
const LIMIT_2000 = 2000
const LIMIT_80 = 80
const HTTP_OK_STATUS = 200
const EMPTY_PATCH_2 = 'EMPTY_PATCH' as const
const SHIPPING_METHODS = 'shipping-methods' as const
const WRITE = 'write' as const
const FREE_THRESHOLD_REQUIRED_2 = 'FREE_THRESHOLD_REQUIRED' as const
const FREE_THRESHOLD_NOT_APPLICABLE_2 = 'FREE_THRESHOLD_NOT_APPLICABLE' as const
const SHIPPING_METHOD_NOT_FOUND_2 = 'SHIPPING_METHOD_NOT_FOUND' as const
const INVALID_SHIPPING_METHOD_2 = 'INVALID_SHIPPING_METHOD' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const SHIPPING_METHOD_CODE_EXISTS_2 = 'SHIPPING_METHOD_CODE_EXISTS' as const
const ADMIN_SHIPPING_METHOD_PATCH_2 = '[ADMIN_SHIPPING_METHOD_PATCH]' as const
const SHIPPING_METHOD_SAVE_FAILED_2 = 'SHIPPING_METHOD_SAVE_FAILED' as const
const ADMIN_SHIPPING_METHOD_DELETE_2 = '[ADMIN_SHIPPING_METHOD_DELETE]' as const
const SHIPPING_METHOD_DELETE_FAILED_2 = 'SHIPPING_METHOD_DELETE_FAILED' as const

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

const patchSchema = z
   .object({
      code: z
         .string()
         .trim()
         .min(PAIR_COUNT)
         .max(LIMIT_40)
         .regex(/^[a-z0-9-]+$/)
         .refine(isValidMethodCode, apiT(INVALID_SHIPPING_METHOD_CODE))
         .optional(),
      title: z.string().trim().min(PAIR_COUNT).max(PERCENT_SCALE).optional(),
      description: z
         .string()
         .trim()
         .max(HTTP_INTERNAL_ERROR_STATUS)
         .nullable()
         .optional(),
      type: z.enum([FLAT_RATE, FREE, FREE_ABOVE]).optional(),
      amount: z.number().int().min(0).max(MAX_TOMAN).optional(),
      freeAbove: z.number().int().min(0).max(MAX_TOMAN).nullable().optional(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().min(0).max(LIMIT_10000).optional(),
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
         .optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: EMPTY_PATCH_2,
   })

interface Context {
   params: Promise<{ methodId: string }>
}

/* Returns the actor (not just a boolean) so mutations can name who made
   them in the audit trail. */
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

type PatchInput = z.infer<typeof patchSchema>

/* A FreeAbove method needs a threshold; any other type must not carry one.
   The threshold may come from the existing row when the patch omits it. */
function freeThresholdError(
   input: PatchInput,
   current: { type: string; freeAbove: number | null }
): 'FREE_THRESHOLD_REQUIRED' | 'FREE_THRESHOLD_NOT_APPLICABLE' | null {
   const nextType = input.type ?? current.type
   const nextThreshold =
      input.freeAbove === undefined ? current.freeAbove : input.freeAbove
   if (nextType === FREE_ABOVE && nextThreshold == null)
      return FREE_THRESHOLD_REQUIRED_2
   if (nextType !== FREE_ABOVE && input.freeAbove != null)
      return FREE_THRESHOLD_NOT_APPLICABLE_2
   return null
}

function patchData(input: PatchInput) {
   return {
      ...input,
      ...(input.type === FREE ? { amount: 0 } : {}),
      ...(input.type && input.type !== FREE_ABOVE ? { freeAbove: null } : {}),
      ...(input.allowedCities
         ? {
              allowedCities: [
                 ...new Set(
                    input.allowedCities
                       .map((city) => city.trim())
                       .filter(Boolean)
                 ),
              ],
           }
         : {}),
   }
}

async function PATCHImpl(req: Request, { params }: Context) {
   const actor = await adminActor(req)
   if (!actor) return forbidden()
   const { methodId } = await params

   try {
      const input = patchSchema.parse(await req.json())
      const current = await prisma.shippingMethod.findUnique({
         where: { id: methodId },
      })
      if (!current)
         return NextResponse.json(
            { message: SHIPPING_METHOD_NOT_FOUND_2 },
            { status: 404 }
         )

      const thresholdError = freeThresholdError(input, current)
      if (thresholdError) {
         return NextResponse.json({ message: thresholdError }, { status: 400 })
      }

      /* Diff against the row as read plus exactly the fields being written
         (including the derived amount/freeAbove resets in `patchData`); a
         save that changes nothing writes no audit row. A duplicate code
         (P2002) still propagates out of the transaction to the handler
         below. */
      const data = patchData(input)
      const before = shippingMethodSnapshot(current)
      const changes = diffFields(before, { ...before, ...data })
      const method = await prisma.$transaction(async (tx) => {
         const updated = await tx.shippingMethod.update({
            where: { id: methodId },
            data,
         })
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: 'SHIPPING_METHOD_UPDATE',
               entityType: 'ShippingMethod',
               entityId: methodId,
               changes,
            })
         }
         return updated
      })
      return NextResponse.json(method)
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
      console.error(ADMIN_SHIPPING_METHOD_PATCH_2, error)
      return NextResponse.json(
         { message: SHIPPING_METHOD_SAVE_FAILED_2 },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, { params }: Context) {
   const actor = await adminActor(req)
   if (!actor) return forbidden()
   const { methodId } = await params

   try {
      const existing = await prisma.shippingMethod.findUnique({
         where: { id: methodId },
      })
      if (!existing)
         return NextResponse.json(
            { message: SHIPPING_METHOD_NOT_FOUND_2 },
            { status: 404 }
         )

      /* Keep historical order relations intact; deletion is a soft disable.
         Disabling an already-disabled method is a no-op and writes no audit
         row; otherwise the snapshot records what was switched off. */
      const method = await prisma.$transaction(async (tx) => {
         const updated = await tx.shippingMethod.update({
            where: { id: methodId },
            data: { isActive: false },
         })
         if (existing.isActive) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: 'SHIPPING_METHOD_DELETE',
               entityType: 'ShippingMethod',
               entityId: methodId,
               metadata: {
                  softDelete: true,
                  before: shippingMethodSnapshot(existing),
               },
            })
         }
         return updated
      })
      return NextResponse.json({ deleted: true, method })
   } catch (error) {
      console.error(ADMIN_SHIPPING_METHOD_DELETE_2, error)
      return NextResponse.json(
         { message: SHIPPING_METHOD_DELETE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
