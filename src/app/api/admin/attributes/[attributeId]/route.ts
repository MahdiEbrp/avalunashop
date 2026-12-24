import { verifyGroupExists } from '@/lib/attribute-groups'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { attributeDefinitionPatchSchema } from '@/lib/catalog-schemas'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const CONTRACT_ATTRIBUTES = 'attributes' as const
const READ_ACCESS = 'read' as const
const CODE_ATTRIBUTE_ID_REQUIRED = 'ATTRIBUTE_ID_REQUIRED' as const
const CODE_ATTRIBUTE_NOT_FOUND = 'ATTRIBUTE_NOT_FOUND' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_ADMIN_ATTRIBUTE_GET = '[ADMIN_ATTRIBUTE_GET]' as const
const CODE_ATTRIBUTE_READ_FAILED = 'ATTRIBUTE_READ_FAILED' as const
const CODE_ATTRIBUTE_TYPE_IN_USE = 'ATTRIBUTE_TYPE_IN_USE' as const
const CODE_CATEGORY_NOT_FOUND = 'CATEGORY_NOT_FOUND' as const
const WRITE_ACCESS = 'write' as const
const CODE_INVALID_ATTRIBUTE = 'INVALID_ATTRIBUTE' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2025 = 'P2025' as const
const CODE_ADMIN_ATTRIBUTE_PATCH = '[ADMIN_ATTRIBUTE_PATCH]' as const
const CODE_ATTRIBUTE_UPDATE_FAILED = 'ATTRIBUTE_UPDATE_FAILED' as const
const CODE_ADMIN_ATTRIBUTE_DELETE = '[ADMIN_ATTRIBUTE_DELETE]' as const
const CODE_ATTRIBUTE_DELETE_FAILED = 'ATTRIBUTE_DELETE_FAILED' as const

interface RouteContext {
   params: Promise<{ attributeId: string }>
}

/**
 * `/api/admin/attributes/:id`
 *
 * GET    — one definition with options + category links.
 * PATCH  — rename / retype / toggle flags. Retyping is refused (409) while
 *          products still carry values of the old shape, so specs never
 *          silently turn into empty rows. Renaming the definition propagates
 *          everywhere automatically: products link by id, never by name.
 * DELETE — soft-retire when values exist (isActive=false keeps history and
 *          storefront filters stable), hard-delete only when nothing uses it.
 */

const include = {
   options: {
      orderBy: [{ sortOrder: 'asc' as const }, { label: 'asc' as const }],
   },
   categories: { select: { categoryId: true, isRequired: true } },
   group: { select: { id: true, name: true, sortOrder: true } },
}

type AttributePatchInput = z.infer<typeof attributeDefinitionPatchSchema>

/** Spread-safe update payload: only fields the client actually sent. */
function buildAttributeUpdateData(
   input: AttributePatchInput,
   categoryIds: string[]
) {
   const data: Record<string, unknown> = {}
   if (input.name !== undefined) data.name = input.name
   if (input.type !== undefined) data.type = input.type
   if (input.unit !== undefined) data.unit = input.unit
   if (input.isFilterable !== undefined) data.isFilterable = input.isFilterable
   if (input.isRequired !== undefined) data.isRequired = input.isRequired
   if (input.showOnProductPage !== undefined)
      data.showOnProductPage = input.showOnProductPage
   /* `groupId: null` is a real instruction — «move to سایر مشخصات» — so the
      check is against `undefined`, which alone means «leave it alone». */
   if (input.groupId !== undefined) data.groupId = input.groupId ?? null
   if (input.isGlobal !== undefined) data.isGlobal = input.isGlobal
   if (input.categoryIds !== undefined) {
      data.categories = {
         deleteMany: {},
         create: categoryIds.map((categoryId) => ({ categoryId })),
      }
   }
   return data
}

export async function GET(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, CONTRACT_ATTRIBUTES, READ_ACCESS)))
      return forbidden()

   try {
      const { attributeId } = await context.params
      if (!attributeId) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_ID_REQUIRED },
            { status: 400 }
         )
      }
      const attribute = await prisma.attributeDefinition.findUnique({
         where: { id: attributeId },
         include,
      })
      if (!attribute) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_NOT_FOUND },
            { status: 404 }
         )
      }
      return NextResponse.json(attribute, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER },
      })
   } catch (error) {
      console.error(CODE_ADMIN_ATTRIBUTE_GET, error)
      return NextResponse.json(
         { message: CODE_ATTRIBUTE_READ_FAILED },
         { status: 500 }
      )
   }
}

/**
 * Retyping a definition that products already filled values for is refused:
 * the stored rows would no longer match the type's shape. Returns a 409
 * response, or null when the change (or absence of one) is fine.
 */
async function verifyTypeChangeAllowed(
   attributeId: string,
   newType: string | undefined
): Promise<NextResponse | null> {
   if (!newType) return null
   const existing = await prisma.attributeDefinition.findUnique({
      where: { id: attributeId },
      select: { type: true },
   })
   if (!existing || existing.type === newType) return null
   const used = await prisma.productAttributeValue.count({
      where: { definitionId: attributeId },
   })
   if (used === 0) return null
   return NextResponse.json(
      { message: CODE_ATTRIBUTE_TYPE_IN_USE },
      { status: 409 }
   )
}

async function verifyCategoriesExist(
   categoryIds: string[]
): Promise<NextResponse | null> {
   if (categoryIds.length === 0) return null
   const categories = await prisma.category.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true },
   })
   if (categories.length === categoryIds.length) return null
   return NextResponse.json(
      { message: CODE_CATEGORY_NOT_FOUND },
      { status: 400 }
   )
}

async function PATCHImpl(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, CONTRACT_ATTRIBUTES, WRITE_ACCESS)))
      return forbidden()

   try {
      const { attributeId } = await context.params
      if (!attributeId) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_ID_REQUIRED },
            { status: 400 }
         )
      }
      const input = attributeDefinitionPatchSchema.parse(await req.json())

      const existing = await prisma.attributeDefinition.findUnique({
         where: { id: attributeId },
         select: { id: true, type: true },
      })
      if (!existing) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_NOT_FOUND },
            { status: 404 }
         )
      }

      const typeError = await verifyTypeChangeAllowed(attributeId, input.type)
      if (typeError) return typeError

      const categoryIds = input.categoryIds ?? []
      const categoryError = await verifyCategoriesExist(categoryIds)
      if (categoryError) return categoryError

      const groupError = await verifyGroupExists(input.groupId)
      if (groupError) return groupError

      const attribute = await prisma.attributeDefinition.update({
         where: { id: attributeId },
         data: buildAttributeUpdateData(input, categoryIds),
         include,
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(attribute)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_ATTRIBUTE },
            { status: 400 }
         )
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CONTRACT_CODE in error &&
         error.code === CONTRACT_P2025
      ) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_NOT_FOUND },
            { status: 404 }
         )
      }
      console.error(CODE_ADMIN_ATTRIBUTE_PATCH, error)
      return NextResponse.json(
         { message: CODE_ATTRIBUTE_UPDATE_FAILED },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, CONTRACT_ATTRIBUTES, WRITE_ACCESS)))
      return forbidden()

   try {
      const { attributeId } = await context.params
      if (!attributeId) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_ID_REQUIRED },
            { status: 400 }
         )
      }
      const used = await prisma.productAttributeValue.count({
         where: { definitionId: attributeId },
      })

      if (used > 0) {
         /* Products (and possibly orders' spec history) reference it: retire
            instead of deleting, so nothing silently loses its specs. */
         const attribute = await prisma.attributeDefinition.update({
            where: { id: attributeId },
            data: { isActive: false },
            select: { id: true, isActive: true },
         })
         revalidateTag(CATALOG_TAG, { expire: 0 })
         return NextResponse.json({ ...attribute, archived: true })
      }

      await prisma.attributeDefinition.delete({ where: { id: attributeId } })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ deleted: true })
   } catch (error) {
      if (
         typeof error === 'object' &&
         error !== null &&
         CONTRACT_CODE in error &&
         error.code === CONTRACT_P2025
      ) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_NOT_FOUND },
            { status: 404 }
         )
      }
      console.error(CODE_ADMIN_ATTRIBUTE_DELETE, error)
      return NextResponse.json(
         { message: CODE_ATTRIBUTE_DELETE_FAILED },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
