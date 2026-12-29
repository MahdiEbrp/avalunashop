import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { wouldCreateCycle } from '@/lib/category-cycle'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { catalogSeoFields } from '@/lib/product-seo'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PAIR_COUNT = 2
const PERCENT_SCALE = 100
const HTTP_INTERNAL_ERROR_STATUS = 500
const LIMIT_100000 = 100_000
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const CATEGORIES = 'categories' as const
const READ = 'read' as const
const CATEGORY_ID_REQUIRED_2 = 'CATEGORY_ID_REQUIRED' as const
const CATEGORY_NOT_FOUND_2 = 'CATEGORY_NOT_FOUND' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const ADMIN_CATEGORY_GET_2 = '[ADMIN_CATEGORY_GET]' as const
const CATEGORY_READ_FAILED_2 = 'CATEGORY_READ_FAILED' as const
const WRITE = 'write' as const
const CATEGORY_CYCLE_2 = 'CATEGORY_CYCLE' as const
const INVALID_CATEGORY_2 = 'INVALID_CATEGORY' as const
const CODE = 'code' as const
const P2025_2 = 'P2025' as const
const P2002_2 = 'P2002' as const
const CATEGORY_ALREADY_EXISTS_2 = 'CATEGORY_ALREADY_EXISTS' as const
const ADMIN_CATEGORY_PATCH_2 = '[ADMIN_CATEGORY_PATCH]' as const
const CATEGORY_UPDATE_FAILED_2 = 'CATEGORY_UPDATE_FAILED' as const
const CATEGORY_HAS_PRODUCTS_2 = 'CATEGORY_HAS_PRODUCTS' as const
const CATEGORY_SIBLING_CONFLICT_2 = 'CATEGORY_SIBLING_CONFLICT' as const
const ADMIN_CATEGORY_DELETE_2 = '[ADMIN_CATEGORY_DELETE]' as const
const CATEGORY_DELETE_FAILED_2 = 'CATEGORY_DELETE_FAILED' as const
const ACTION_CATEGORY_UPDATE = 'CATEGORY_UPDATE' as const
const ACTION_CATEGORY_DELETE = 'CATEGORY_DELETE' as const
const ENTITY_CATEGORY = 'Category' as const

/** The category columns the trail compares; `id` identifies, it does not change. */
function auditableCategory(row: {
   title?: string | null
   description?: string | null
   image?: string | null
   seoTitle?: string | null
   seoDescription?: string | null
   parentId?: string | null
   isActive?: boolean | null
   sortOrder?: number | null
}) {
   return {
      title: row.title ?? null,
      description: row.description ?? null,
      image: row.image ?? null,
      seoTitle: row.seoTitle ?? null,
      seoDescription: row.seoDescription ?? null,
      parentId: row.parentId ?? null,
      isActive: row.isActive ?? null,
      sortOrder: row.sortOrder ?? null,
   }
}

interface RouteContext {
   params: Promise<{ categoryId: string }>
}

const categoryPatchSchema = z
   .object({
      title: z.string().trim().min(PAIR_COUNT).max(PERCENT_SCALE).optional(),
      description: z
         .string()
         .trim()
         .max(HTTP_INTERNAL_ERROR_STATUS)
         .nullable()
         .optional(),
      image: mediaUrlSchema.nullable().optional(),
      ...catalogSeoFields,
      parentId: z.string().trim().min(1).nullable().optional(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().min(0).max(LIMIT_100000).optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

export async function GET(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, CATEGORIES, READ))) return forbidden()

   try {
      const { categoryId } = await context.params
      if (!categoryId)
         return NextResponse.json(
            { message: CATEGORY_ID_REQUIRED_2 },
            { status: 400 }
         )
      const category = await prisma.category.findUnique({
         where: { id: categoryId },
         include: { _count: { select: { products: true } } },
      })
      if (!category)
         return NextResponse.json(
            { message: CATEGORY_NOT_FOUND_2 },
            { status: 404 }
         )
      return NextResponse.json(category, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(ADMIN_CATEGORY_GET_2, error)
      return NextResponse.json(
         { message: CATEGORY_READ_FAILED_2 },
         { status: 500 }
      )
   }
}

async function PATCHImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CATEGORIES, WRITE)
   if (!actor) return forbidden()

   try {
      const { categoryId } = await context.params
      if (!categoryId)
         return NextResponse.json(
            { message: CATEGORY_ID_REQUIRED_2 },
            { status: 400 }
         )
      const input = categoryPatchSchema.parse(await req.json())
      if (
         input.parentId !== undefined &&
         (await wouldCreateCycle(categoryId, input.parentId ?? null))
      ) {
         return NextResponse.json(
            { message: CATEGORY_CYCLE_2 },
            { status: 400 }
         )
      }
      const category = await prisma.$transaction(async (tx) => {
         /* «Before» is read inside the transaction; a missing row still
            surfaces as the update's P2025, mapped to the same 404. */
         const before = await tx.category.findUnique({
            where: { id: categoryId },
         })
         const updated = await tx.category.update({
            where: { id: categoryId },
            data: input,
         })
         const changes = diffFields(
            before ? auditableCategory(before) : null,
            auditableCategory(updated)
         )
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_CATEGORY_UPDATE,
               entityType: ENTITY_CATEGORY,
               entityId: categoryId,
               changes,
            })
         }
         return updated
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(category)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_CATEGORY_2 },
            { status: 400 }
         )
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2025_2
      ) {
         return NextResponse.json(
            { message: CATEGORY_NOT_FOUND_2 },
            { status: 404 }
         )
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2002_2
      ) {
         return NextResponse.json(
            { message: CATEGORY_ALREADY_EXISTS_2 },
            { status: 409 }
         )
      }
      console.error(ADMIN_CATEGORY_PATCH_2, error)
      return NextResponse.json(
         { message: CATEGORY_UPDATE_FAILED_2 },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CATEGORIES, WRITE)
   if (!actor) return forbidden()

   try {
      const { categoryId } = await context.params
      if (!categoryId)
         return NextResponse.json(
            { message: CATEGORY_ID_REQUIRED_2 },
            { status: 400 }
         )
      const existing = await prisma.category.findUnique({
         where: { id: categoryId },
      })
      if (!existing)
         return NextResponse.json(
            { message: CATEGORY_NOT_FOUND_2 },
            { status: 404 }
         )

      const products = await prisma.product.count({
         where: { categories: { some: { id: categoryId } } },
      })
      if (products > 0) {
         return NextResponse.json(
            { message: CATEGORY_HAS_PRODUCTS_2 },
            { status: 409 }
         )
      }

      await prisma.$transaction(async (tx) => {
         await tx.category.delete({ where: { id: categoryId } })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_CATEGORY_DELETE,
            entityType: ENTITY_CATEGORY,
            entityId: categoryId,
            metadata: { before: auditableCategory(existing) },
         })
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ deleted: true })
   } catch (error) {
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2002_2
      ) {
         return NextResponse.json(
            { message: CATEGORY_SIBLING_CONFLICT_2 },
            { status: 409 }
         )
      }
      console.error(ADMIN_CATEGORY_DELETE_2, error)
      return NextResponse.json(
         { message: CATEGORY_DELETE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
