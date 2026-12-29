import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { catalogSeoFields } from '@/lib/product-seo'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_100 = 100
const MAX_DESCRIPTION_500 = 500
const MAX_SORT_ORDER_100000 = 100_000
const CONTRACT_CATEGORIES = 'categories' as const
const READ_ACCESS = 'read' as const
const SORT_ASCENDING = 'asc' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_ADMIN_CATEGORIES_GET = '[ADMIN_CATEGORIES_GET]' as const
const CODE_CATEGORIES_READ_FAILED = 'CATEGORIES_READ_FAILED' as const
const WRITE_ACCESS = 'write' as const
const CODE_PARENT_NOT_FOUND = 'PARENT_NOT_FOUND' as const
const CODE_INVALID_CATEGORY = 'INVALID_CATEGORY' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_CATEGORY_ALREADY_EXISTS = 'CATEGORY_ALREADY_EXISTS' as const
const CODE_ADMIN_CATEGORIES_POST = '[ADMIN_CATEGORIES_POST]' as const
const CODE_CATEGORY_CREATE_FAILED = 'CATEGORY_CREATE_FAILED' as const
const ACTION_CATEGORY_CREATE = 'CATEGORY_CREATE' as const
const ENTITY_CATEGORY = 'Category' as const

const categorySchema = z.object({
   title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_100),
   description: z
      .string()
      .trim()
      .max(MAX_DESCRIPTION_500)
      .optional()
      .nullable(),
   image: mediaUrlSchema.optional().nullable(),
   ...catalogSeoFields,
   parentId: z.string().trim().min(1).optional().nullable(),
   isActive: z.boolean().optional(),
   sortOrder: z.number().int().min(0).max(MAX_SORT_ORDER_100000).optional(),
})

export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_CATEGORIES, READ_ACCESS)))
      return forbidden()

   try {
      const categories = await prisma.category.findMany({
         include: { _count: { select: { products: true } } },
         orderBy: [{ sortOrder: SORT_ASCENDING }, { title: SORT_ASCENDING }],
      })
      return NextResponse.json(categories, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER },
      })
   } catch (error) {
      console.error(CODE_ADMIN_CATEGORIES_GET, error)
      return NextResponse.json(
         { message: CODE_CATEGORIES_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, CONTRACT_CATEGORIES, WRITE_ACCESS)
   if (!actor) return forbidden()

   try {
      const input = categorySchema.parse(await req.json())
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
      const category = await prisma.$transaction(async (tx) => {
         const created = await tx.category.create({
            data: {
               title: input.title,
               description: input.description ?? null,
               image: input.image ?? null,
               seoTitle: input.seoTitle ?? null,
               seoDescription: input.seoDescription ?? null,
               parentId: input.parentId ?? null,
               isActive: input.isActive ?? true,
               sortOrder: input.sortOrder ?? 0,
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
                  seoTitle: created.seoTitle ?? null,
                  seoDescription: created.seoDescription ?? null,
                  parentId: created.parentId ?? null,
                  isActive: created.isActive ?? null,
                  sortOrder: created.sortOrder ?? null,
               },
            },
         })
         return created
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(category, { status: 201 })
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
            { message: CODE_CATEGORY_ALREADY_EXISTS },
            { status: 409 }
         )
      }
      console.error(CODE_ADMIN_CATEGORIES_POST, error)
      return NextResponse.json(
         { message: CODE_CATEGORY_CREATE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
