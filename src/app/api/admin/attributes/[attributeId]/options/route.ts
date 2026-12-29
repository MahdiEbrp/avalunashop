import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { attributeOptionInputSchema } from '@/lib/catalog-schemas'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { MAX_OPTION_VALUES } from '@/lib/variants'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const ATTRIBUTES = 'attributes' as const
const WRITE = 'write' as const
const ATTRIBUTE_ID_REQUIRED_2 = 'ATTRIBUTE_ID_REQUIRED' as const
const ATTRIBUTE_NOT_FOUND_2 = 'ATTRIBUTE_NOT_FOUND' as const
const INVALID_OPTION_2 = 'INVALID_OPTION' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const OPTION_ALREADY_EXISTS_2 = 'OPTION_ALREADY_EXISTS' as const
const ADMIN_ATTRIBUTE_OPTIONS_POST_2 = '[ADMIN_ATTRIBUTE_OPTIONS_POST]' as const
const OPTION_CREATE_FAILED_2 = 'OPTION_CREATE_FAILED' as const
const DUPLICATE_OPTION_VALUES = 'Duplicate option values' as const
const OPTION_IN_USE_2 = 'OPTION_IN_USE' as const
const SORT_ASCENDING = 'asc' as const
const ADMIN_ATTRIBUTE_OPTIONS_PUT_2 = '[ADMIN_ATTRIBUTE_OPTIONS_PUT]' as const
const OPTION_UPDATE_FAILED_2 = 'OPTION_UPDATE_FAILED' as const
const ACTION_ATTRIBUTE_CREATE = 'ATTRIBUTE_CREATE' as const
const ACTION_ATTRIBUTE_UPDATE = 'ATTRIBUTE_UPDATE' as const
const ENTITY_ATTRIBUTE = 'Attribute' as const

interface RouteContext {
   params: Promise<{ attributeId: string }>
}

/**
 * `/api/admin/attributes/:id/options`
 *
 * POST — add one permitted value to a SELECT/COLOR attribute (the "quick
 * create an option" action inside the product wizard). Duplicate values on
 * the same definition return the existing option (200) instead of a 500 or
 * a silent second row — the wizard can type «مشکی» twice and stay sane.
 *
 * PUT  — replace the whole ordered list (the admin option editor). Ordering
 * is the array's order: the admin reorders with buttons, and sending one
 * list means the server never has to infer which item moved where from a
 * sequence of one-at-a-time PATCHes, each of which can fail halfway.
 *
 * The list is applied in a transaction, and an option that products already
 * reference cannot be dropped — deleting it would leave those products with
 * a value pointing at nothing.
 */

async function POSTImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, ATTRIBUTES, WRITE)
   if (!actor) return forbidden()

   try {
      const { attributeId } = await context.params
      if (!attributeId) {
         return NextResponse.json(
            { message: ATTRIBUTE_ID_REQUIRED_2 },
            { status: 400 }
         )
      }
      const input = attributeOptionInputSchema.parse(await req.json())

      const definition = await prisma.attributeDefinition.findUnique({
         where: { id: attributeId },
         select: { id: true, type: true, isActive: true },
      })
      if (!definition?.isActive) {
         return NextResponse.json(
            { message: ATTRIBUTE_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      const existing = await prisma.attributeOption.findUnique({
         where: {
            definitionId_value: {
               definitionId: attributeId,
               value: input.value,
            },
         },
      })
      if (existing) {
         return NextResponse.json(existing, { status: 200 })
      }

      const count = await prisma.attributeOption.count({
         where: { definitionId: attributeId },
      })
      /* A duplicate value returned above (`200`) created nothing and
         leaves no row; only a real insert is audited, against the
         definition it belongs to. */
      const option = await prisma.$transaction(async (tx) => {
         const created = await tx.attributeOption.create({
            data: {
               definitionId: attributeId,
               label: input.label,
               value: input.value,
               colorCode: input.colorCode ?? null,
               sortOrder: count,
            },
         })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_ATTRIBUTE_CREATE,
            entityType: ENTITY_ATTRIBUTE,
            entityId: attributeId,
            metadata: {
               option: {
                  id: created.id,
                  label: created.label,
                  value: created.value,
                  colorCode: created.colorCode ?? null,
                  sortOrder: created.sortOrder ?? count,
               },
            },
         })
         return created
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(option, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_OPTION_2 },
            { status: 400 }
         )
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2002_2
      ) {
         return NextResponse.json(
            { message: OPTION_ALREADY_EXISTS_2 },
            { status: 409 }
         )
      }
      console.error(ADMIN_ATTRIBUTE_OPTIONS_POST_2, error)
      return NextResponse.json(
         { message: OPTION_CREATE_FAILED_2 },
         { status: 500 }
      )
   }
}
const reorderSchema = z.object({
   options: z
      .array(attributeOptionInputSchema)
      .max(MAX_OPTION_VALUES)
      .refine(
         (options) => {
            const values = options.map((option) => option.value)
            return new Set(values).size === values.length
         },
         { message: DUPLICATE_OPTION_VALUES }
      ),
})

async function PUTImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, ATTRIBUTES, WRITE)
   if (!actor) return forbidden()

   try {
      const { attributeId } = await context.params
      if (!attributeId) {
         return NextResponse.json(
            { message: ATTRIBUTE_ID_REQUIRED_2 },
            { status: 400 }
         )
      }
      const input = reorderSchema.parse(await req.json())

      const definition = await prisma.attributeDefinition.findUnique({
         where: { id: attributeId },
         select: { id: true, type: true, isActive: true },
      })
      if (!definition?.isActive) {
         return NextResponse.json(
            { message: ATTRIBUTE_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      const current = await prisma.attributeOption.findMany({
         where: { definitionId: attributeId },
         select: {
            id: true,
            label: true,
            value: true,
            colorCode: true,
            sortOrder: true,
            _count: { select: { values: true } },
         },
         orderBy: [{ sortOrder: SORT_ASCENDING }, { label: SORT_ASCENDING }],
      })
      const keptIds = new Set(
         input.options
            .map((option) => option.id)
            .filter((id): id is string => typeof id === 'string')
      )
      const dropped = current.filter((option) => !keptIds.has(option.id))
      const droppedInUse = dropped.filter((option) => option._count.values > 0)

      if (droppedInUse.length > 0) {
         return NextResponse.json({ message: OPTION_IN_USE_2 }, { status: 409 })
      }

      const before = current.map((option) => ({
         id: option.id,
         label: option.label ?? null,
         value: option.value ?? null,
         colorCode: option.colorCode ?? null,
         sortOrder: option.sortOrder ?? null,
      }))
      const after = input.options.map((option, index) => ({
         id: option.id ?? null,
         label: option.label,
         value: option.value,
         colorCode: option.colorCode ?? null,
         sortOrder: index,
      }))

      /* One transaction: a half-applied reorder would leave the list with
         duplicate `sortOrder` values and no way to tell the intended order. */
      await prisma.$transaction(async (tx) => {
         await tx.attributeOption.deleteMany({
            where: { id: { in: dropped.map((option) => option.id) } },
         })

         for (const [index, option] of input.options.entries()) {
            const data = {
               label: option.label,
               value: option.value,
               colorCode: option.colorCode ?? null,
               sortOrder: index,
            }
            await (option.id && current.some((row) => row.id === option.id)
               ? tx.attributeOption.update({
                    where: { id: option.id },
                    data,
                 })
               : tx.attributeOption.create({
                    data: { definitionId: attributeId, ...data },
                 }))
         }

         const changes = diffFields({ options: before }, { options: after })
         /* Saving the stored list unchanged is a no-op. One row covers
            the whole replace — creates, edits, drops and the reorder —
            because that is the one decision the editor made. */
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_ATTRIBUTE_UPDATE,
               entityType: ENTITY_ATTRIBUTE,
               entityId: attributeId,
               changes,
               metadata: {
                  optionsReplace: true,
                  before,
                  after,
                  droppedOptionIds: dropped.map((option) => option.id),
               },
            })
         }
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })

      const saved = await prisma.attributeOption.findMany({
         where: { definitionId: attributeId },
         orderBy: [{ sortOrder: SORT_ASCENDING }, { label: SORT_ASCENDING }],
      })

      return NextResponse.json(saved)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_OPTION_2 },
            { status: 422 }
         )
      }
      console.error(ADMIN_ATTRIBUTE_OPTIONS_PUT_2, error)
      return NextResponse.json(
         { message: OPTION_UPDATE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const PUT = withBrowserMutationReceipt(PUTImpl)
