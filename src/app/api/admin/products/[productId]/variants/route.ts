import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { productVariantsSchema } from '@/lib/catalog-schemas'
import prisma from '@/lib/prisma'
import {
   CONFLICT_SYNC_CODES,
   CatalogSyncError,
   type OptionInput,
   syncProductVariants,
} from '@/lib/product-catalog-sync'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const CONTRACT_PRODUCTS = 'products' as const
const READ_ACCESS = 'read' as const
const CODE_PRODUCT_ID_REQUIRED = 'PRODUCT_ID_REQUIRED' as const
const SORT_ASCENDING = 'asc' as const
const CODE_PRODUCT_NOT_FOUND = 'PRODUCT_NOT_FOUND' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_ADMIN_PRODUCT_VARIANTS_GET = '[ADMIN_PRODUCT_VARIANTS_GET]' as const
const CODE_VARIANTS_READ_FAILED = 'VARIANTS_READ_FAILED' as const
const WRITE_ACCESS = 'write' as const
const CODE_NO_OPTIONS_DEFINED = 'NO_OPTIONS_DEFINED' as const
const CODE_INVALID_VARIANTS = 'INVALID_VARIANTS' as const
const HTTP_STATUS_409 = 409
const HTTP_STATUS_400 = 400
const CODE_ADMIN_PRODUCT_VARIANTS_POST =
   '[ADMIN_PRODUCT_VARIANTS_POST]' as const
const CODE_VARIANTS_SYNC_FAILED = 'VARIANTS_SYNC_FAILED' as const

interface RouteContext {
   params: Promise<{ productId: string }>
}

/**
 * `/api/admin/products/:id/variants`
 *
 * GET    — current options + variants (what the wizard's variant table shows).
 * POST   — replace the variant matrix. The body carries the full desired
 *          variant list (`{ variants: [...] }`); the existing option axes of
 *          the product are kept as-is (axes are edited through the product
 *          PATCH / options sync). Duplicates, caps and the order-history
 *          guard are enforced by `planVariantSync` inside the transaction.
 *
 * The wizard can also call the product PATCH with `options` + `variants`
 * together; this endpoint exists for the standalone "manage versions" flow
 * where only the matrix changes.
 */

const postSchema = z.object({ variants: productVariantsSchema })

/* The variant columns the audit trail records. Price, discount and stock are
   the point of the exercise — they decide what a customer pays and whether
   the combination can be bought — but sku, image and availability move in
   the same sync, so they ride along. `updatedAt` is excluded: it differs on
   every save and would make a no-op matrix look like an edit. */
const variantAuditSelect = {
   id: true,
   sku: true,
   price: true,
   discount: true,
   stock: true,
   image: true,
   isAvailable: true,
   sortOrder: true,
   optionValues: { select: { optionValueId: true } },
} as const

interface VariantAuditRow {
   id: string
   sku: string | null
   price: number | null
   discount: number | null
   stock: number
   image: string | null
   isAvailable: boolean
   sortOrder: number
   optionValues: { optionValueId: string }[]
}

function variantSnapshot(row: VariantAuditRow): Record<string, unknown> {
   return {
      sku: row.sku ?? null,
      price: row.price ?? null,
      discount: row.discount ?? null,
      stock: row.stock ?? null,
      image: row.image ?? null,
      isAvailable: row.isAvailable ?? null,
      sortOrder: row.sortOrder ?? null,
      /* The combination itself, as a sorted id list so a relinked variant
         diffs even when every scalar stayed put. */
      optionValueIds: (row.optionValues ?? [])
         .map((link) => link.optionValueId)
         .toSorted((a, b) => a.localeCompare(b)),
   }
}

export async function GET(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, CONTRACT_PRODUCTS, READ_ACCESS)))
      return forbidden()

   try {
      const { productId } = await context.params
      if (!productId) {
         return NextResponse.json(
            { message: CODE_PRODUCT_ID_REQUIRED },
            { status: 400 }
         )
      }
      const product = await prisma.product.findUnique({
         where: { id: productId },
         select: {
            id: true,
            options: {
               orderBy: { sortOrder: SORT_ASCENDING },
               include: { values: { orderBy: { sortOrder: SORT_ASCENDING } } },
            },
            variants: {
               orderBy: { sortOrder: SORT_ASCENDING },
               include: {
                  optionValues: {
                     include: { optionValue: { include: { option: true } } },
                  },
               },
            },
         },
      })
      if (!product) {
         return NextResponse.json(
            { message: CODE_PRODUCT_NOT_FOUND },
            { status: 404 }
         )
      }
      return NextResponse.json(product, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER },
      })
   } catch (error) {
      console.error(CODE_ADMIN_PRODUCT_VARIANTS_GET, error)
      return NextResponse.json(
         { message: CODE_VARIANTS_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, CONTRACT_PRODUCTS, WRITE_ACCESS)
   if (!actor) return forbidden()

   try {
      const { productId } = await context.params
      if (!productId) {
         return NextResponse.json(
            { message: CODE_PRODUCT_ID_REQUIRED },
            { status: 400 }
         )
      }
      const input = postSchema.parse(await req.json())

      const product = await prisma.product.findUnique({
         where: { id: productId },
         select: { id: true },
      })
      if (!product) {
         return NextResponse.json(
            { message: CODE_PRODUCT_NOT_FOUND },
            { status: 404 }
         )
      }

      /* Keep the current axes untouched: re-feed them into the sync so the
         variant diff below sees stable option-value ids. */
      const currentOptions = await prisma.productOption.findMany({
         where: { productId },
         orderBy: { sortOrder: SORT_ASCENDING },
         include: { values: { orderBy: { sortOrder: SORT_ASCENDING } } },
      })
      const options: OptionInput[] = currentOptions.map((option) => ({
         id: option.id,
         title: option.title,
         values: option.values.map((value) => ({
            id: value.id,
            value: value.value,
            colorCode: value.colorCode,
         })),
      }))

      if (input.variants.length > 0 && options.length === 0) {
         return NextResponse.json(
            { message: CODE_NO_OPTIONS_DEFINED },
            { status: 400 }
         )
      }

      /* The sync is a matrix replace, so the trail is derived from the rows
         themselves: snapshot before, sync, snapshot after, then one audit
         row per created / changed / removed variant — all inside the same
         transaction, so a variant price can never move without its record.
         A matrix that comes back identical writes nothing. */
      await prisma.$transaction(async (tx) => {
         const before = await tx.productVariant.findMany({
            where: { productId },
            select: variantAuditSelect,
         })
         await syncProductVariants(tx, productId, {
            options,
            variants: input.variants.map((variant) => ({
               id: variant.id ?? null,
               values: variant.values,
               sku: variant.sku ?? null,
               price: variant.price ?? null,
               discount: variant.discount ?? null,
               stock: variant.stock ?? 0,
               image: variant.image ?? null,
               isAvailable: variant.isAvailable ?? true,
            })),
         })
         const after = await tx.productVariant.findMany({
            where: { productId },
            select: variantAuditSelect,
         })

         const actorRole = auditActorRole(actor.roles)
         const beforeById = new Map(
            before.map((row) => [row.id, variantSnapshot(row)])
         )
         const afterIds = new Set<string>()
         for (const row of after) {
            afterIds.add(row.id)
            const afterSnapshot = variantSnapshot(row)
            const beforeSnapshot = beforeById.get(row.id)
            if (!beforeSnapshot) {
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole,
                  action: 'PRODUCT_VARIANT_CREATE',
                  entityType: 'ProductVariant',
                  entityId: row.id,
                  metadata: { productId, after: afterSnapshot },
               })
               continue
            }
            const changes = diffFields(beforeSnapshot, afterSnapshot)
            if (changes) {
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole,
                  action: 'PRODUCT_VARIANT_UPDATE',
                  entityType: 'ProductVariant',
                  entityId: row.id,
                  changes,
                  metadata: { productId },
               })
            }
         }
         for (const [variantId, beforeSnapshot] of beforeById) {
            if (afterIds.has(variantId)) continue
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole,
               action: 'PRODUCT_VARIANT_DELETE',
               entityType: 'ProductVariant',
               entityId: variantId,
               metadata: { productId, before: beforeSnapshot },
            })
         }
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      const fresh = await prisma.product.findUnique({
         where: { id: productId },
         select: {
            id: true,
            variants: {
               orderBy: { sortOrder: SORT_ASCENDING },
               include: {
                  optionValues: {
                     include: { optionValue: { include: { option: true } } },
                  },
               },
            },
         },
      })
      return NextResponse.json(fresh?.variants ?? [], { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_VARIANTS },
            { status: 400 }
         )
      }
      if (error instanceof CatalogSyncError) {
         return NextResponse.json(
            { message: error.code },
            {
               status: CONFLICT_SYNC_CODES.includes(error.code)
                  ? HTTP_STATUS_409
                  : HTTP_STATUS_400,
            }
         )
      }
      console.error(CODE_ADMIN_PRODUCT_VARIANTS_POST, error)
      return NextResponse.json(
         { message: CODE_VARIANTS_SYNC_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
