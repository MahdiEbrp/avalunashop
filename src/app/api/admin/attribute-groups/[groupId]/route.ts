import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PAIR_COUNT = 2
const LIMIT_60 = 60
const MILLISECONDS_PER_SECOND = 1000
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const P2025_2 = 'P2025' as const
const ATTRIBUTE_GROUPS = 'attribute-groups' as const
const READ = 'read' as const
const ATTRIBUTE_GROUP_NOT_FOUND_2 = 'ATTRIBUTE_GROUP_NOT_FOUND' as const
const SORT_ASCENDING = 'asc' as const
const ADMIN_ATTRIBUTE_GROUP_GET_2 = '[ADMIN_ATTRIBUTE_GROUP_GET]' as const
const ATTRIBUTE_GROUP_READ_FAILED_2 = 'ATTRIBUTE_GROUP_READ_FAILED' as const
const WRITE = 'write' as const
const INVALID_ATTRIBUTE_GROUP_2 = 'INVALID_ATTRIBUTE_GROUP' as const
const ATTRIBUTE_GROUP_NAME_EXISTS_2 = 'ATTRIBUTE_GROUP_NAME_EXISTS' as const
const ADMIN_ATTRIBUTE_GROUP_PATCH_2 = '[ADMIN_ATTRIBUTE_GROUP_PATCH]' as const
const ATTRIBUTE_GROUP_UPDATE_FAILED_2 = 'ATTRIBUTE_GROUP_UPDATE_FAILED' as const
const ADMIN_ATTRIBUTE_GROUP_DELETE_2 = '[ADMIN_ATTRIBUTE_GROUP_DELETE]' as const
const ATTRIBUTE_GROUP_DELETE_FAILED_2 = 'ATTRIBUTE_GROUP_DELETE_FAILED' as const
const ACTION_ATTRIBUTE_UPDATE = 'ATTRIBUTE_UPDATE' as const
const ACTION_ATTRIBUTE_DELETE = 'ATTRIBUTE_DELETE' as const
const ENTITY_ATTRIBUTE = 'Attribute' as const

/** The group columns the trail compares. */
function auditableGroup(row: {
   name?: string | null
   sortOrder?: number | null
   isActive?: boolean | null
}) {
   return {
      name: row.name ?? null,
      sortOrder: row.sortOrder ?? null,
      isActive: row.isActive ?? null,
   }
}

/**
 * `/api/admin/attribute-groups/[groupId]`
 *
 * GET    — one section with its attributes.
 * PATCH  — rename, reorder, activate/deactivate.
 * DELETE — remove the section, leaving its attributes ungrouped. The
 *          attributes themselves are never deleted: a section is a view, and
 *          deleting the view must not delete what it showed.
 */

const patchSchema = z
   .object({
      name: z.string().trim().min(PAIR_COUNT).max(LIMIT_60).optional(),
      sortOrder: z
         .number()
         .int()
         .min(0)
         .max(MILLISECONDS_PER_SECOND)
         .optional(),
      isActive: z.boolean().optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

const isUniqueViolation = (error: unknown): boolean =>
   typeof error === 'object' &&
   error !== null &&
   CODE in error &&
   error.code === P2002_2

const isNotFound = (error: unknown): boolean =>
   typeof error === 'object' &&
   error !== null &&
   CODE in error &&
   error.code === P2025_2

interface RouteContext {
   params: Promise<{ groupId?: string }>
}

export async function GET(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, ATTRIBUTE_GROUPS, READ)))
      return forbidden()

   try {
      const { groupId } = await context.params
      if (!groupId) {
         return NextResponse.json(
            { message: ATTRIBUTE_GROUP_NOT_FOUND_2 },
            { status: 400 }
         )
      }

      const group = await prisma.attributeGroup.findUnique({
         where: { id: groupId },
         select: {
            id: true,
            name: true,
            sortOrder: true,
            isActive: true,
            definitions: {
               select: {
                  id: true,
                  name: true,
                  key: true,
                  type: true,
                  _count: { select: { values: true } },
               },
               orderBy: { name: SORT_ASCENDING },
            },
         },
      })

      if (!group) {
         return NextResponse.json(
            { message: ATTRIBUTE_GROUP_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      return NextResponse.json(group)
   } catch (error) {
      console.error(ADMIN_ATTRIBUTE_GROUP_GET_2, error)
      return NextResponse.json(
         { message: ATTRIBUTE_GROUP_READ_FAILED_2 },
         { status: 500 }
      )
   }
}

async function PATCHImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, ATTRIBUTE_GROUPS, WRITE)
   if (!actor) return forbidden()

   try {
      const { groupId } = await context.params
      if (!groupId) {
         return NextResponse.json(
            { message: ATTRIBUTE_GROUP_NOT_FOUND_2 },
            { status: 400 }
         )
      }

      const input = patchSchema.parse(await req.json())

      const group = await prisma.$transaction(async (tx) => {
         /* «Before» inside the transaction; a missing row still surfaces
            as the update's P2025, mapped to the same 404. */
         const before = await tx.attributeGroup.findUnique({
            where: { id: groupId },
            select: {
               id: true,
               name: true,
               sortOrder: true,
               isActive: true,
            },
         })
         const updated = await tx.attributeGroup.update({
            where: { id: groupId },
            data: input,
            select: {
               id: true,
               name: true,
               sortOrder: true,
               isActive: true,
            },
         })
         const changes = diffFields(
            before ? auditableGroup(before) : null,
            auditableGroup(updated)
         )
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_ATTRIBUTE_UPDATE,
               entityType: ENTITY_ATTRIBUTE,
               entityId: groupId,
               changes,
               metadata: { group: { id: groupId } },
            })
         }
         return updated
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })

      return NextResponse.json(group)
   } catch (error) {
      if (error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_ATTRIBUTE_GROUP_2 },
            { status: 422 }
         )
      }
      if (isUniqueViolation(error)) {
         return NextResponse.json(
            { message: ATTRIBUTE_GROUP_NAME_EXISTS_2 },
            { status: 409 }
         )
      }
      if (isNotFound(error)) {
         return NextResponse.json(
            { message: ATTRIBUTE_GROUP_NOT_FOUND_2 },
            { status: 404 }
         )
      }
      console.error(ADMIN_ATTRIBUTE_GROUP_PATCH_2, error)
      return NextResponse.json(
         { message: ATTRIBUTE_GROUP_UPDATE_FAILED_2 },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, ATTRIBUTE_GROUPS, WRITE)
   if (!actor) return forbidden()

   try {
      const { groupId } = await context.params
      if (!groupId) {
         return NextResponse.json(
            { message: ATTRIBUTE_GROUP_NOT_FOUND_2 },
            { status: 400 }
         )
      }

      /* Detach first, then delete. The schema already says `onDelete: SetNull`,
         but doing it explicitly means the count below is a real count of the
         attributes this call is about to ungroup, and it stays correct if the
         relation's action is ever changed. All three writes share one
         transaction now, so a failed delete no longer leaves the section
         standing with its attributes already ungrouped. */
      const detached = await prisma.$transaction(async (tx) => {
         const before = await tx.attributeGroup.findUnique({
            where: { id: groupId },
            select: {
               id: true,
               name: true,
               sortOrder: true,
               isActive: true,
            },
         })
         const ungrouped = await tx.attributeDefinition.updateMany({
            where: { groupId },
            data: { groupId: null },
         })

         const deleted = await tx.attributeGroup.delete({
            where: { id: groupId },
         })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_ATTRIBUTE_DELETE,
            entityType: ENTITY_ATTRIBUTE,
            entityId: groupId,
            metadata: {
               group: { id: groupId },
               before: auditableGroup(before ?? deleted),
               ungrouped: ungrouped.count,
            },
         })

         return ungrouped
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })

      return NextResponse.json({
         deleted: true,
         ungrouped: detached.count,
      })
   } catch (error) {
      if (isNotFound(error)) {
         return NextResponse.json(
            { message: ATTRIBUTE_GROUP_NOT_FOUND_2 },
            { status: 404 }
         )
      }
      console.error(ADMIN_ATTRIBUTE_GROUP_DELETE_2, error)
      return NextResponse.json(
         { message: ATTRIBUTE_GROUP_DELETE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
