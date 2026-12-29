import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_100 = 100
const MAX_DESCRIPTION_500 = 500
const CONTRACT_CATEGORIES = 'categories' as const
const WRITE_ACCESS = 'write' as const
const CASE_INSENSITIVE = 'insensitive' as const
const CODE_PARENT_NOT_FOUND = 'PARENT_NOT_FOUND' as const
const CODE_INVALID_CATEGORY = 'INVALID_CATEGORY' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_CATEGORY_SIBLING_CONFLICT = 'CATEGORY_SIBLING_CONFLICT' as const
const CODE_ADMIN_CATEGORIES_QUICK_CREATE =
   '[ADMIN_CATEGORIES_QUICK_CREATE]' as const
const CODE_CATEGORY_CREATE_FAILED = 'CATEGORY_CREATE_FAILED' as const
const ACTION_CATEGORY_CREATE = 'CATEGORY_CREATE' as const
const ENTITY_CATEGORY = 'Category' as const

/**
 * `POST /api/admin/categories/quick-create`
 *
 * The wizard's "category not in the tree? create it" action — including
 * subcategories (`parentId`). Find-or-create by title (exact match, trimmed,
 * case-insensitive, within the same parent): if the category already exists it is returned
 * with `created: false`, so the form auto-selects it without a second tab.
 */

const quickCreateSchema = z.object({
   title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_100),
   description: z
      .string()
      .trim()
      .max(MAX_DESCRIPTION_500)
      .optional()
      .nullable(),
   image: mediaUrlSchema.optional().nullable(),
   parentId: z.string().trim().min(1).optional().nullable(),
})

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, CONTRACT_CATEGORIES, WRITE_ACCESS)
   if (!actor) return forbidden()

   try {
      const input = quickCreateSchema.parse(await req.json())

      const existing = await prisma.category.findFirst({
         where: {
            parentId: input.parentId ?? null,
            title: { equals: input.title, mode: CASE_INSENSITIVE },
         },
      })
      if (existing) {
         return NextResponse.json({ ...existing, created: false })
      }

      if (input.parentId) {
         const parent = await prisma.category.findUnique({
            where: { id: input.parentId },
            select: { id: true },
         })
         if (!parent) {
            return NextResponse.json(
               { message: CODE_PARENT_NOT_FOUND },
               { status: 400 }
            )
         }
      }

      const count = await prisma.category.count({
         where: { parentId: input.parentId ?? null },
      })
      /* Only the create branch is audited: an existing category returned
         with `created: false` changed nothing. */
      const category = await prisma.$transaction(async (tx) => {
         const created = await tx.category.create({
            data: {
               title: input.title,
               description: input.description ?? null,
               image: input.image ?? null,
               parentId: input.parentId ?? null,
               isActive: true,
               sortOrder: count,
            },
         })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_CATEGORY_CREATE,
            entityType: ENTITY_CATEGORY,
            entityId: created.id,
            metadata: {
               after: {
                  title: created.title,
                  description: created.description ?? null,
                  image: created.image ?? null,
                  parentId: created.parentId ?? null,
                  isActive: created.isActive ?? null,
                  sortOrder: created.sortOrder ?? null,
               },
               quickCreate: true,
            },
         })
         return created
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ ...category, created: true }, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_CATEGORY },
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
            { message: CODE_CATEGORY_SIBLING_CONFLICT },
            { status: 409 }
         )
      }
      console.error(CODE_ADMIN_CATEGORIES_QUICK_CREATE, error)
      return NextResponse.json(
         { message: CODE_CATEGORY_CREATE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
