import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { categoryAttributeLinkSchema } from '@/lib/catalog-schemas'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const CATEGORIES = 'categories' as const
const READ = 'read' as const
const CATEGORY_ID_REQUIRED_2 = 'CATEGORY_ID_REQUIRED' as const
const SORT_ASCENDING = 'asc' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const ADMIN_CATEGORY_ATTRIBUTES_GET_2 =
   '[ADMIN_CATEGORY_ATTRIBUTES_GET]' as const
const CATEGORY_ATTRIBUTES_READ_FAILED_2 =
   'CATEGORY_ATTRIBUTES_READ_FAILED' as const
const WRITE = 'write' as const
const NOT_FOUND_2 = 'NOT_FOUND' as const
const ALREADY_LINKED_2 = 'ALREADY_LINKED' as const
const INVALID_LINK_2 = 'INVALID_LINK' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const ADMIN_CATEGORY_ATTRIBUTES_POST_2 =
   '[ADMIN_CATEGORY_ATTRIBUTES_POST]' as const
const LINK_CREATE_FAILED_2 = 'LINK_CREATE_FAILED' as const
const ATTRIBUTE_ID = 'attributeId' as const
const ADMIN_CATEGORY_ATTRIBUTES_DELETE_2 =
   '[ADMIN_CATEGORY_ATTRIBUTES_DELETE]' as const
const UNLINK_FAILED_2 = 'UNLINK_FAILED' as const
const MILLISECONDS_PER_SECOND = 1000
const HTTP_OK_STATUS = 200
const CATEGORY_NOT_FOUND_2 = 'CATEGORY_NOT_FOUND' as const
const INVALID_ATTRIBUTE_2 = 'INVALID_ATTRIBUTE' as const
const ATTRIBUTE_NOT_FOUND_2 = 'ATTRIBUTE_NOT_FOUND' as const
const ADMIN_CATEGORY_ATTRIBUTES_PUT_2 =
   '[ADMIN_CATEGORY_ATTRIBUTES_PUT]' as const
const ATTRIBUTE_UPDATE_FAILED_2 = 'ATTRIBUTE_UPDATE_FAILED' as const
const ACTION_CATEGORY_UPDATE = 'CATEGORY_UPDATE' as const
const ENTITY_CATEGORY = 'Category' as const

interface RouteContext {
   params: Promise<{ categoryId: string }>
}

/**
 * `/api/admin/categories/:id/attributes`
 *
 * GET    — the attributes linked to this category (with their options), which
 *          is exactly what the product wizard offers for products in it.
 * POST   — link an existing attribute ({ attributeId, isRequired?, sortOrder? }).
 * PUT    — replace the whole list, in order (the «ویژگی‌های این دسته» editor).
 * DELETE — unlink via `?attributeId=…`. Unlinking never deletes product
 *          values; it only removes the attribute from this category's form.
 */

export async function GET(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, CATEGORIES, READ))) return forbidden()

   try {
      const { categoryId } = await context.params
      if (!categoryId) {
         return NextResponse.json(
            { message: CATEGORY_ID_REQUIRED_2 },
            { status: 400 }
         )
      }
      const links = await prisma.categoryAttribute.findMany({
         where: { categoryId },
         include: {
            attribute: {
               include: {
                  options: {
                     orderBy: [
                        { sortOrder: SORT_ASCENDING },
                        { label: SORT_ASCENDING },
                     ],
                  },
               },
            },
         },
         orderBy: [{ sortOrder: SORT_ASCENDING }],
      })

      return NextResponse.json(
         links.map((link) => ({
            ...link.attribute,
            linkRequired: link.isRequired,
         })),
         { headers: { 'Cache-Control': PRIVATE_NO_STORE } }
      )
   } catch (error) {
      console.error(ADMIN_CATEGORY_ATTRIBUTES_GET_2, error)
      return NextResponse.json(
         { message: CATEGORY_ATTRIBUTES_READ_FAILED_2 },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CATEGORIES, WRITE)
   if (!actor) return forbidden()

   try {
      const { categoryId } = await context.params
      if (!categoryId) {
         return NextResponse.json(
            { message: CATEGORY_ID_REQUIRED_2 },
            { status: 400 }
         )
      }
      const input = categoryAttributeLinkSchema.parse(await req.json())

      const [category, attribute] = await Promise.all([
         prisma.category.findUnique({
            where: { id: categoryId },
            select: { id: true },
         }),
         prisma.attributeDefinition.findUnique({
            where: { id: input.attributeId },
            select: { id: true },
         }),
      ])
      if (!category || !attribute) {
         return NextResponse.json({ message: NOT_FOUND_2 }, { status: 404 })
      }

      const existing = await prisma.categoryAttribute.findUnique({
         where: {
            categoryId_attributeId: {
               categoryId,
               attributeId: input.attributeId,
            },
         },
         select: { categoryId: true },
      })
      if (existing) {
         return NextResponse.json(
            { message: ALREADY_LINKED_2 },
            { status: 409 }
         )
      }

      const link = await prisma.$transaction(async (tx) => {
         const created = await tx.categoryAttribute.create({
            data: {
               categoryId,
               attributeId: input.attributeId,
               isRequired: input.isRequired ?? false,
               sortOrder: input.sortOrder ?? 0,
            },
         })
         /* Assignment is a category change, not an attribute edit: the
            definition itself is untouched, this category's form gained a
            field. */
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_CATEGORY_UPDATE,
            entityType: ENTITY_CATEGORY,
            entityId: categoryId,
            metadata: {
               attributeAssignment: 'link',
               attributeId: input.attributeId,
               isRequired: input.isRequired ?? false,
               sortOrder: input.sortOrder ?? 0,
            },
         })
         return created
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(link, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json({ message: INVALID_LINK_2 }, { status: 400 })
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2002_2
      ) {
         return NextResponse.json(
            { message: ALREADY_LINKED_2 },
            { status: 409 }
         )
      }
      console.error(ADMIN_CATEGORY_ATTRIBUTES_POST_2, error)
      return NextResponse.json(
         { message: LINK_CREATE_FAILED_2 },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CATEGORIES, WRITE)
   if (!actor) return forbidden()

   try {
      const { categoryId } = await context.params
      const { searchParams } = new URL(req.url)
      const attributeId = searchParams.get(ATTRIBUTE_ID)
      if (!categoryId || !attributeId) {
         return NextResponse.json(
            { message: CATEGORY_ID_REQUIRED_2 },
            { status: 400 }
         )
      }

      await prisma.$transaction(async (tx) => {
         const before = await tx.categoryAttribute.findUnique({
            where: {
               categoryId_attributeId: { categoryId, attributeId },
            },
            select: {
               attributeId: true,
               isRequired: true,
               sortOrder: true,
            },
         })
         const removed = await tx.categoryAttribute.deleteMany({
            where: { categoryId, attributeId },
         })
         /* Unlinking a link that was not there changed nothing. */
         if (removed.count > 0) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_CATEGORY_UPDATE,
               entityType: ENTITY_CATEGORY,
               entityId: categoryId,
               metadata: {
                  attributeAssignment: 'unlink',
                  attributeId,
                  before: before ?? { attributeId },
               },
            })
         }
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ unlinked: true })
   } catch (error) {
      console.error(ADMIN_CATEGORY_ATTRIBUTES_DELETE_2, error)
      return NextResponse.json({ message: UNLINK_FAILED_2 }, { status: 500 })
   }
}
const replaceSchema = z.object({
   attributes: z
      .array(
         z.object({
            attributeId: z.string().min(1),
            isRequired: z.boolean().optional(),
            sortOrder: z
               .number()
               .int()
               .min(0)
               .max(MILLISECONDS_PER_SECOND)
               .optional(),
         })
      )
      .max(HTTP_OK_STATUS),
})

/**
 * Replace this category's attribute list in one write.
 *
 * The editor reorders and toggles «الزامی» on rows that are already saved, so
 * a per-row POST/DELETE pair would leave the list half-updated when one call
 * fails. One list in, one transaction out: the order is the array's order.
 *
 * Unlinking is not deleting: `ProductAttributeValue` rows for products in this
 * category keep pointing at the definition, which now simply stops appearing
 * in this category's form. T7 cleans those up explicitly, with a notice.
 */
async function PUTImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CATEGORIES, WRITE)
   if (!actor) return forbidden()

   try {
      const { categoryId } = await context.params
      if (!categoryId) {
         return NextResponse.json(
            { message: CATEGORY_ID_REQUIRED_2 },
            { status: 400 }
         )
      }
      const input = replaceSchema.parse(await req.json())

      const category = await prisma.category.findUnique({
         where: { id: categoryId },
         select: { id: true },
      })
      if (!category) {
         return NextResponse.json(
            { message: CATEGORY_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      const ids = input.attributes.map((link) => link.attributeId)
      if (new Set(ids).size !== ids.length) {
         return NextResponse.json(
            { message: INVALID_ATTRIBUTE_2 },
            { status: 422 }
         )
      }

      const existing = await prisma.attributeDefinition.findMany({
         where: { id: { in: ids } },
         select: { id: true },
      })
      if (existing.length !== ids.length) {
         return NextResponse.json(
            { message: ATTRIBUTE_NOT_FOUND_2 },
            { status: 422 }
         )
      }

      const before = await prisma.categoryAttribute.findMany({
         where: { categoryId },
         select: { attributeId: true, isRequired: true, sortOrder: true },
         orderBy: [{ sortOrder: SORT_ASCENDING }],
      })
      const after = input.attributes.map((link, index) => ({
         attributeId: link.attributeId,
         isRequired: link.isRequired ?? false,
         sortOrder: link.sortOrder ?? index,
      }))

      await prisma.$transaction(async (tx) => {
         await tx.categoryAttribute.deleteMany({ where: { categoryId } })

         for (const link of after) {
            await tx.categoryAttribute.create({
               data: {
                  categoryId,
                  attributeId: link.attributeId,
                  isRequired: link.isRequired,
                  sortOrder: link.sortOrder,
               },
            })
         }

         const changes = diffFields(
            { attributes: before },
            { attributes: after }
         )
         /* Saving the list exactly as stored is a no-op. */
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_CATEGORY_UPDATE,
               entityType: ENTITY_CATEGORY,
               entityId: categoryId,
               changes,
               metadata: {
                  attributeAssignment: 'replace',
                  before,
                  after,
               },
            })
         }
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })

      const saved = await prisma.categoryAttribute.findMany({
         where: { categoryId },
         select: { attributeId: true, isRequired: true, sortOrder: true },
         orderBy: [{ sortOrder: SORT_ASCENDING }],
      })

      return NextResponse.json(saved)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_ATTRIBUTE_2 },
            { status: 422 }
         )
      }
      console.error(ADMIN_CATEGORY_ATTRIBUTES_PUT_2, error)
      return NextResponse.json(
         { message: ATTRIBUTE_UPDATE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
export const PUT = withBrowserMutationReceipt(PUTImpl)
