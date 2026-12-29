import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_NAME_2 = 2
const MAX_NAME_60 = 60
const MAX_SORT_ORDER_1000 = 1000
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CONTRACT_ATTRIBUTE_GROUPS = 'attribute-groups' as const
const READ_ACCESS = 'read' as const
const SORT_ASCENDING = 'asc' as const
const CODE_ADMIN_ATTRIBUTE_GROUPS_GET = '[ADMIN_ATTRIBUTE_GROUPS_GET]' as const
const CODE_ATTRIBUTE_GROUPS_READ_FAILED =
   'ATTRIBUTE_GROUPS_READ_FAILED' as const
const WRITE_ACCESS = 'write' as const
const CODE_ATTRIBUTE_GROUP_NAME_EXISTS = 'ATTRIBUTE_GROUP_NAME_EXISTS' as const
const CODE_INVALID_ATTRIBUTE_GROUP = 'INVALID_ATTRIBUTE_GROUP' as const
const CODE_ADMIN_ATTRIBUTE_GROUPS_POST =
   '[ADMIN_ATTRIBUTE_GROUPS_POST]' as const
const CODE_ATTRIBUTE_GROUP_CREATE_FAILED =
   'ATTRIBUTE_GROUP_CREATE_FAILED' as const
const ACTION_ATTRIBUTE_CREATE = 'ATTRIBUTE_CREATE' as const
const ENTITY_ATTRIBUTE = 'Attribute' as const

/**
 * `/api/admin/attribute-groups`
 *
 * GET  — every section with a count of the attributes in it, for the group
 *        manager and the attribute form's picker.
 * POST — create a section. Names are unique: two «صفحه‌نمایش» sections would
 *        render as two identical headings on the same product page.
 */

const createSchema = z.object({
   name: z.string().trim().min(MIN_NAME_2).max(MAX_NAME_60),
   sortOrder: z.number().int().min(0).max(MAX_SORT_ORDER_1000).optional(),
   isActive: z.boolean().optional(),
})

const isUniqueViolation = (error: unknown): boolean =>
   typeof error === 'object' &&
   error !== null &&
   CONTRACT_CODE in error &&
   error.code === CONTRACT_P2002

export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_ATTRIBUTE_GROUPS, READ_ACCESS)))
      return forbidden()

   try {
      const groups = await prisma.attributeGroup.findMany({
         select: {
            id: true,
            name: true,
            sortOrder: true,
            isActive: true,
            _count: { select: { definitions: true } },
         },
         orderBy: [{ sortOrder: SORT_ASCENDING }, { name: SORT_ASCENDING }],
      })

      return NextResponse.json(groups)
   } catch (error) {
      console.error(CODE_ADMIN_ATTRIBUTE_GROUPS_GET, error)
      return NextResponse.json(
         { message: CODE_ATTRIBUTE_GROUPS_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await requirePermission(
      req,
      CONTRACT_ATTRIBUTE_GROUPS,
      WRITE_ACCESS
   )
   if (!actor) return forbidden()

   try {
      const input = createSchema.parse(await req.json())

      const existing = await prisma.attributeGroup.findUnique({
         where: { name: input.name },
         select: { id: true },
      })
      if (existing) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_GROUP_NAME_EXISTS },
            { status: 409 }
         )
      }

      /* New sections go last unless the caller places them; `NaN` from an
         empty table becomes 0 rather than breaking the insert. */
      let sortOrder = input.sortOrder
      if (sortOrder === undefined) {
         const highest = await prisma.attributeGroup.aggregate({
            _max: { sortOrder: true },
         })
         sortOrder = (highest._max.sortOrder ?? -1) + 1
      }

      const group = await prisma.$transaction(async (tx) => {
         const created = await tx.attributeGroup.create({
            data: {
               name: input.name,
               sortOrder,
               isActive: input.isActive ?? true,
            },
            select: {
               id: true,
               name: true,
               sortOrder: true,
               isActive: true,
            },
         })
         /* Groups share the attribute actions: a section is part of how
            attributes are presented, and `metadata.group` says which
            kind of row this was. */
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_ATTRIBUTE_CREATE,
            entityType: ENTITY_ATTRIBUTE,
            entityId: created.id,
            metadata: {
               group: {
                  id: created.id,
                  name: created.name,
                  sortOrder: created.sortOrder ?? null,
                  isActive: created.isActive ?? null,
               },
            },
         })
         return created
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })

      return NextResponse.json(group, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_ATTRIBUTE_GROUP },
            { status: 422 }
         )
      }
      if (isUniqueViolation(error)) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_GROUP_NAME_EXISTS },
            { status: 409 }
         )
      }
      console.error(CODE_ADMIN_ATTRIBUTE_GROUPS_POST, error)
      return NextResponse.json(
         { message: CODE_ATTRIBUTE_GROUP_CREATE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
