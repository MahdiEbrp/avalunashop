import { verifyGroupExists } from '@/lib/attribute-groups'
import { normalizeAttributeKey } from '@/lib/attributes'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { attributeDefinitionCreateSchema } from '@/lib/catalog-schemas'
import { resolveEffectiveAttributes } from '@/lib/effective-attributes'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MAX_CATEGORY_IDS_2000 = 2000
const CONTRACT_ATTRIBUTES = 'attributes' as const
const READ_ACCESS = 'read' as const
const CATEGORYIDS_HEADER = 'categoryIds' as const
const FILTERABLE_HEADER = 'filterable' as const
const ATTRIBUTE_VALUE_SEPARATOR = ',' as const
const TRUE_ARIA_VALUE = 'true' as const
const SORT_ASCENDING = 'asc' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_INVALID_QUERY = 'INVALID_QUERY' as const
const CODE_ADMIN_ATTRIBUTES_GET = '[ADMIN_ATTRIBUTES_GET]' as const
const CODE_ATTRIBUTES_READ_FAILED = 'ATTRIBUTES_READ_FAILED' as const
const WRITE_ACCESS = 'write' as const
const CODE_CATEGORY_NOT_FOUND = 'CATEGORY_NOT_FOUND' as const
const CONTRACT_NUMBER = 'NUMBER' as const
const CODE_INVALID_ATTRIBUTE = 'INVALID_ATTRIBUTE' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_ATTRIBUTE_KEY_EXISTS = 'ATTRIBUTE_KEY_EXISTS' as const
const CODE_ADMIN_ATTRIBUTES_POST = '[ADMIN_ATTRIBUTES_POST]' as const
const CODE_ATTRIBUTE_CREATE_FAILED = 'ATTRIBUTE_CREATE_FAILED' as const
const ACTION_ATTRIBUTE_CREATE = 'ATTRIBUTE_CREATE' as const
const ENTITY_ATTRIBUTE = 'Attribute' as const

/**
 * `/api/admin/attributes`
 *
 * GET  — every attribute definition with its options and category links.
 *        Optional `?categoryIds=a,b` narrows the list to the attributes
 *        linked to those categories (what the product wizard shows for the
 *        selected categories); `?filterable=true` narrows to storefront
 *        filter facets.
 * POST — create a definition (optionally with its first options and category
 *        links). The machine `key` is derived from the name when omitted and
 *        always de-duplicated; creating the same name twice is a 409, not a
 *        silent duplicate.
 */

/**
 * Definition ids effective for these categories: own links, every ancestor's
 * links, and every global attribute.
 *
 * The tree is read whole because a resolver that only sees the requested ids
 * cannot walk up; the table is small and the alternative is four copies of
 * this rule that disagree.
 */
async function resolveIdsForCategories(
   categoryIds: string[]
): Promise<string[]> {
   const [nodes, links, globals] = await Promise.all([
      prisma.category.findMany({ select: { id: true, parentId: true } }),
      prisma.categoryAttribute.findMany({
         include: {
            attribute: {
               select: {
                  id: true,
                  name: true,
                  key: true,
                  type: true,
                  unit: true,
                  isActive: true,
                  isGlobal: true,
                  isFilterable: true,
                  isRequired: true,
                  showOnProductPage: true,
                  groupId: true,
               },
            },
         },
      }),
      prisma.attributeDefinition.findMany({
         where: { isGlobal: true },
         select: {
            id: true,
            name: true,
            key: true,
            type: true,
            unit: true,
            isActive: true,
            isGlobal: true,
            isFilterable: true,
            isRequired: true,
            showOnProductPage: true,
            groupId: true,
         },
      }),
   ])

   return resolveEffectiveAttributes(categoryIds, nodes, links, globals).map(
      (attribute) => attribute.id
   )
}

const querySchema = z.object({
   categoryIds: z.string().max(MAX_CATEGORY_IDS_2000).optional(),
   filterable: z.string().optional(),
})

export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_ATTRIBUTES, READ_ACCESS)))
      return forbidden()

   try {
      const { searchParams } = new URL(req.url)
      const query = querySchema.parse({
         categoryIds: searchParams.get(CATEGORYIDS_HEADER) ?? undefined,
         filterable: searchParams.get(FILTERABLE_HEADER) ?? undefined,
      })
      const categoryIds = (query.categoryIds ?? '')
         .split(ATTRIBUTE_VALUE_SEPARATOR)
         .map((part) => part.trim())
         .filter(Boolean)

      /* `?categoryIds=` means «the attributes this product has to fill», not
         «the attributes linked directly to these categories». That includes
         the ones inherited from ancestors and the globals, resolved by the
         same function the publish gate uses — otherwise the wizard offers a
         shorter form than the one the gate will refuse. */
      const effectiveIds =
         categoryIds.length > 0
            ? await resolveIdsForCategories(categoryIds)
            : null

      const attributes = await prisma.attributeDefinition.findMany({
         where: {
            isActive: true,
            ...(query.filterable === TRUE_ARIA_VALUE
               ? { isFilterable: true }
               : {}),
            ...(effectiveIds ? { id: { in: effectiveIds } } : {}),
         },
         include: {
            options: {
               orderBy: [
                  { sortOrder: SORT_ASCENDING },
                  { label: SORT_ASCENDING },
               ],
            },
            categories: {
               select: {
                  categoryId: true,
                  isRequired: true,
                  /* The wizard needs the title to say «از دستهٔ …» on a field
                     that only applies through an ancestor. */
                  category: { select: { title: true } },
               },
            },
            group: { select: { id: true, name: true, sortOrder: true } },
         },
         orderBy: [{ name: SORT_ASCENDING }],
      })

      /* Flatten the category title onto the link so the client does not have
         to walk a nested shape for a label it renders once per row. */
      const shaped = attributes.map((attribute) => ({
         ...attribute,
         categoryLabels: attribute.categories.map((link) => ({
            categoryId: link.categoryId,
            title: link.category.title,
         })),
      }))

      return NextResponse.json(shaped, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER },
      })
   } catch (error) {
      if (error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_QUERY },
            { status: 400 }
         )
      }
      console.error(CODE_ADMIN_ATTRIBUTES_GET, error)
      return NextResponse.json(
         { message: CODE_ATTRIBUTES_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, CONTRACT_ATTRIBUTES, WRITE_ACCESS)
   if (!actor) return forbidden()

   try {
      const input = attributeDefinitionCreateSchema.parse(await req.json())
      const categoryIds = [...new Set(input.categoryIds)]

      if (categoryIds.length > 0) {
         const categories = await prisma.category.findMany({
            where: { id: { in: categoryIds } },
            select: { id: true },
         })
         if (categories.length !== categoryIds.length) {
            return NextResponse.json(
               { message: CODE_CATEGORY_NOT_FOUND },
               { status: 400 }
            )
         }
      }

      const groupError = await verifyGroupExists(input.groupId)
      if (groupError) return groupError

      const taken = await prisma.attributeDefinition.findMany({
         select: { key: true },
      })
      const key =
         input.key ??
         normalizeAttributeKey(
            input.name,
            taken.map((row) => row.key)
         )

      const attribute = await prisma.$transaction(async (tx) => {
         const created = await tx.attributeDefinition.create({
            data: {
               name: input.name,
               key,
               type: input.type,
               unit:
                  input.type === CONTRACT_NUMBER ? (input.unit ?? null) : null,
               isFilterable: input.isFilterable ?? false,
               isRequired: input.isRequired ?? false,
               showOnProductPage: input.showOnProductPage ?? true,
               groupId: input.groupId ?? null,
               isGlobal: input.isGlobal ?? false,
               ...(input.options && input.options.length > 0
                  ? {
                       options: {
                          create: input.options.map((option, index) => ({
                             label: option.label,
                             value: option.value,
                             colorCode: option.colorCode ?? null,
                             sortOrder: index,
                          })),
                       },
                    }
                  : {}),
               ...(categoryIds.length > 0
                  ? {
                       categories: {
                          create: categoryIds.map((categoryId) => ({
                             categoryId,
                          })),
                       },
                    }
                  : {}),
            },
            include: {
               options: {
                  orderBy: [
                     { sortOrder: SORT_ASCENDING },
                     { label: SORT_ASCENDING },
                  ],
               },
               categories: { select: { categoryId: true, isRequired: true } },
               group: { select: { id: true, name: true, sortOrder: true } },
            },
         })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_ATTRIBUTE_CREATE,
            entityType: ENTITY_ATTRIBUTE,
            entityId: created.id,
            metadata: {
               after: {
                  name: created.name,
                  key: created.key,
                  type: created.type,
                  unit: created.unit ?? null,
                  isFilterable: created.isFilterable ?? null,
                  isRequired: created.isRequired ?? null,
                  isActive: created.isActive ?? null,
                  showOnProductPage: created.showOnProductPage ?? null,
                  isGlobal: created.isGlobal ?? null,
                  groupId: created.groupId ?? null,
                  options: (input.options ?? []).map((option, index) => ({
                     label: option.label,
                     value: option.value,
                     colorCode: option.colorCode ?? null,
                     sortOrder: index,
                  })),
                  categoryIds,
               },
            },
         })
         return created
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(attribute, { status: 201 })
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
         error.code === CONTRACT_P2002
      ) {
         return NextResponse.json(
            { message: CODE_ATTRIBUTE_KEY_EXISTS },
            { status: 409 }
         )
      }
      console.error(CODE_ADMIN_ATTRIBUTES_POST, error)
      return NextResponse.json(
         { message: CODE_ATTRIBUTE_CREATE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
