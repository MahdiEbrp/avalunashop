import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { attributeOptionInputSchema } from '@/lib/catalog-schemas'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const CONTRACT_ATTRIBUTES = 'attributes' as const
const WRITE_ACCESS = 'write' as const
const CODE_ATTRIBUTE_ID_REQUIRED = 'ATTRIBUTE_ID_REQUIRED' as const
const CODE_OPTION_NOT_FOUND = 'OPTION_NOT_FOUND' as const
const CODE_INVALID_OPTION = 'INVALID_OPTION' as const
const CODE_ADMIN_ATTRIBUTE_OPTION_PATCH =
   '[ADMIN_ATTRIBUTE_OPTION_PATCH]' as const
const CODE_OPTION_UPDATE_FAILED = 'OPTION_UPDATE_FAILED' as const
const CODE_OPTION_IN_USE = 'OPTION_IN_USE' as const
const CODE_ADMIN_ATTRIBUTE_OPTION_DELETE =
   '[ADMIN_ATTRIBUTE_OPTION_DELETE]' as const
const CODE_OPTION_DELETE_FAILED = 'OPTION_DELETE_FAILED' as const
const ACTION_ATTRIBUTE_UPDATE = 'ATTRIBUTE_UPDATE' as const
const ACTION_ATTRIBUTE_DELETE = 'ATTRIBUTE_DELETE' as const
const ENTITY_ATTRIBUTE = 'Attribute' as const

interface RouteContext {
   params: Promise<{ attributeId: string; optionId: string }>
}

/**
 * `/api/admin/attributes/:id/options/:optionId`
 *
 * PATCH  — rename the label / change the color code.
 * DELETE — refused (409 OPTION_IN_USE) while any product or variant still
 *          references the option, so no product page ever renders a spec row
 *          with a dangling value.
 */

async function PATCHImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CONTRACT_ATTRIBUTES, WRITE_ACCESS)
   if (!actor) return forbidden()

   try {
      const { attributeId, optionId } = await context.params
      if (!attributeId || !optionId) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_ID_REQUIRED },
            { status: 400 }
         )
      }
      const input = attributeOptionInputSchema.parse(await req.json())

      const option = await prisma.attributeOption.findFirst({
         where: { id: optionId, definitionId: attributeId },
      })
      if (!option) {
         return NextResponse.json(
            { message: CODE_OPTION_NOT_FOUND },
            { status: 404 }
         )
      }

      const updated = await prisma.$transaction(async (tx) => {
         const saved = await tx.attributeOption.update({
            where: { id: optionId },
            data: {
               label: input.label,
               ...(input.colorCode === undefined
                  ? {}
                  : { colorCode: input.colorCode }),
            },
         })
         const changes = diffFields(
            {
               label: option.label ?? null,
               colorCode: option.colorCode ?? null,
            },
            {
               label: saved.label ?? null,
               colorCode: saved.colorCode ?? null,
            }
         )
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_ATTRIBUTE_UPDATE,
               entityType: ENTITY_ATTRIBUTE,
               entityId: attributeId,
               changes,
               metadata: { optionId, value: option.value ?? null },
            })
         }
         return saved
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(updated)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_OPTION },
            { status: 400 }
         )
      }
      console.error(CODE_ADMIN_ATTRIBUTE_OPTION_PATCH, error)
      return NextResponse.json(
         { message: CODE_OPTION_UPDATE_FAILED },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CONTRACT_ATTRIBUTES, WRITE_ACCESS)
   if (!actor) return forbidden()

   try {
      const { attributeId, optionId } = await context.params
      if (!attributeId || !optionId) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_ID_REQUIRED },
            { status: 400 }
         )
      }
      const option = await prisma.attributeOption.findFirst({
         where: { id: optionId, definitionId: attributeId },
      })
      if (!option) {
         return NextResponse.json(
            { message: CODE_OPTION_NOT_FOUND },
            { status: 404 }
         )
      }

      const inUse = await prisma.productAttributeValue.count({
         where: { optionId },
      })
      if (inUse > 0) {
         return NextResponse.json(
            { message: CODE_OPTION_IN_USE },
            { status: 409 }
         )
      }

      await prisma.$transaction(async (tx) => {
         await tx.attributeOption.delete({ where: { id: optionId } })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_ATTRIBUTE_DELETE,
            entityType: ENTITY_ATTRIBUTE,
            entityId: attributeId,
            metadata: {
               optionId,
               before: {
                  id: option.id,
                  label: option.label ?? null,
                  value: option.value ?? null,
                  colorCode: option.colorCode ?? null,
                  sortOrder: option.sortOrder ?? null,
               },
            },
         })
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ deleted: true })
   } catch (error) {
      console.error(CODE_ADMIN_ATTRIBUTE_OPTION_DELETE, error)
      return NextResponse.json(
         { message: CODE_OPTION_DELETE_FAILED },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
