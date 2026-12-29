import {
   isUniqueConstraintViolation,
   skuConflictResponse,
} from '@/lib/admin-product-responses'
import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { mediaUrlSchema } from '@/lib/media-url'
import { MAX_TOMAN } from '@/lib/money'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_60 = 60
const LIMIT_1000000 = 1_000_000
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const PRODUCTS = 'products' as const
const WRITE = 'write' as const
const VARIANT_ID_REQUIRED_2 = 'VARIANT_ID_REQUIRED' as const
const VARIANT_NOT_FOUND_2 = 'VARIANT_NOT_FOUND' as const
const DISCOUNT_EXCEEDS_PRICE_2 = 'DISCOUNT_EXCEEDS_PRICE' as const
const INVALID_VARIANT_2 = 'INVALID_VARIANT' as const
const CODE = 'code' as const
const P2025_2 = 'P2025' as const
const ADMIN_VARIANT_PATCH_2 = '[ADMIN_VARIANT_PATCH]' as const
const VARIANT_UPDATE_FAILED_2 = 'VARIANT_UPDATE_FAILED' as const
const VARIANT_REFERENCED_BY_ORDERS_2 = 'VARIANT_REFERENCED_BY_ORDERS' as const
const ADMIN_VARIANT_DELETE_2 = '[ADMIN_VARIANT_DELETE]' as const
const VARIANT_DELETE_FAILED_2 = 'VARIANT_DELETE_FAILED' as const

interface RouteContext {
   params: Promise<{ productId: string; variantId: string }>
}

/**
 * `/api/admin/products/:id/variants/:variantId`
 *
 * PATCH  — edit ONE combination: price / discount / stock / SKU / image /
 *          sale status. Option-value links are NOT editable here (they
 *          belong to the variant matrix sync) — a historical variant keeps
 *          its combination so orders stay intact.
 * DELETE — remove a combination. Refused while order history references it
 *          (409 VARIANT_REFERENCED_BY_ORDERS); the matrix endpoint turns such
 *          variants into unsellable husks instead.
 */

const variantPatchSchema = z
   .object({
      sku: z.string().trim().min(1).max(LIMIT_60).nullish(),
      price: z.number().int().positive().max(MAX_TOMAN).nullish(),
      discount: z.number().int().min(0).max(MAX_TOMAN).nullish(),
      stock: z.number().int().min(0).max(LIMIT_1000000).optional(),
      image: mediaUrlSchema.nullish(),
      isAvailable: z.boolean().optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      error: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

/* The variant columns the audit trail records — price, discount and stock
   first among equals, since they decide what a customer pays. */
const AUDITABLE_VARIANT_FIELDS = [
   'sku',
   'price',
   'discount',
   'stock',
   'image',
   'isAvailable',
   'sortOrder',
] as const

function variantSnapshot(
   row: Record<string, unknown>
): Record<string, unknown> {
   const picked: Record<string, unknown> = {}
   for (const field of AUDITABLE_VARIANT_FIELDS)
      picked[field] = row[field] ?? null
   return picked
}

/** Spread-safe update payload: only fields the client actually sent. */
function buildVariantUpdateData(input: z.infer<typeof variantPatchSchema>) {
   const data: Record<string, unknown> = {}
   if (input.sku !== undefined) data.sku = input.sku
   if (input.price !== undefined) data.price = input.price
   if (input.discount !== undefined) data.discount = input.discount
   if (input.stock !== undefined) data.stock = input.stock
   if (input.image !== undefined) data.image = input.image
   if (input.isAvailable !== undefined) data.isAvailable = input.isAvailable
   return data
}

async function PATCHImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, PRODUCTS, WRITE)
   if (!actor) return forbidden()

   try {
      const { productId, variantId } = await context.params
      if (!productId || !variantId) {
         return NextResponse.json(
            { message: VARIANT_ID_REQUIRED_2 },
            { status: 400 }
         )
      }
      const input = variantPatchSchema.parse(await req.json())

      const existing = await prisma.productVariant.findFirst({
         where: { id: variantId, productId },
         /* `product.price` is needed for the inherited case below, so it has
            to come back with the variant. */
         select: {
            id: true,
            sku: true,
            price: true,
            discount: true,
            stock: true,
            image: true,
            isAvailable: true,
            sortOrder: true,
            product: { select: { price: true } },
         },
      })
      if (!existing) {
         return NextResponse.json(
            { message: VARIANT_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      /* A NULL `price` does not mean "no price" — it means "inherit the
         product's". Judging only the pair that is present on the variant let
         `discount: 500` through on a product priced 100, because the old check
         bailed out on `price !== null`. Resolve the effective price first, the
         same way `resolveVariantSale` does at read time, and the comparison
         covers the inherited case too. */
      const price = input.price ?? existing.price ?? existing.product.price
      const discount = input.discount ?? existing.discount
      /* `price` cannot be null here: `Product.price` is NOT NULL, so the
         `??` chain always lands on a number. `discount` still can be — a
         variant may inherit the product's discount — and an inherited
         discount needs no comparison because the product row already
         satisfies the same rule. */
      if (discount !== null && discount > price) {
         return NextResponse.json(
            { message: DISCOUNT_EXCEEDS_PRICE_2 },
            { status: 400 }
         )
      }

      const data = buildVariantUpdateData(input)
      /* The diff is judged against the row as read above plus exactly the
         fields being written, so a save that changes nothing writes no
         audit row. Update and audit commit together; a SKU race (P2002)
         still propagates out of the transaction to the handler below. */
      const before = variantSnapshot(existing)
      const changes = diffFields(before, { ...before, ...data })
      const variant = await prisma.$transaction(async (tx) => {
         const updated = await tx.productVariant.update({
            where: { id: variantId },
            data,
            include: {
               optionValues: {
                  include: { optionValue: { include: { option: true } } },
               },
            },
         })
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: 'PRODUCT_VARIANT_UPDATE',
               entityType: 'ProductVariant',
               entityId: variantId,
               changes,
               metadata: { productId },
            })
         }
         return updated
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(variant)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_VARIANT_2 },
            { status: 400 }
         )
      }
      if (isUniqueConstraintViolation(error)) return skuConflictResponse()
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2025_2
      ) {
         return NextResponse.json(
            { message: VARIANT_NOT_FOUND_2 },
            { status: 404 }
         )
      }
      console.error(ADMIN_VARIANT_PATCH_2, error)
      return NextResponse.json(
         { message: VARIANT_UPDATE_FAILED_2 },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   const actor = await requirePermission(req, PRODUCTS, WRITE)
   if (!actor) return forbidden()

   try {
      const { productId, variantId } = await context.params
      if (!productId || !variantId) {
         return NextResponse.json(
            { message: VARIANT_ID_REQUIRED_2 },
            { status: 400 }
         )
      }
      const existing = await prisma.productVariant.findFirst({
         where: { id: variantId, productId },
         select: {
            id: true,
            sku: true,
            price: true,
            discount: true,
            stock: true,
            image: true,
            isAvailable: true,
            sortOrder: true,
         },
      })
      if (!existing) {
         return NextResponse.json(
            { message: VARIANT_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      const referenced = await prisma.orderItem.count({
         where: { variantId },
      })
      if (referenced > 0) {
         return NextResponse.json(
            { message: VARIANT_REFERENCED_BY_ORDERS_2 },
            { status: 409 }
         )
      }

      /* Delete and its audit row commit together; the snapshot is the only
         record of what the combination cost once the row is gone. */
      await prisma.$transaction(async (tx) => {
         await tx.productVariant.delete({ where: { id: variantId } })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: 'PRODUCT_VARIANT_DELETE',
            entityType: 'ProductVariant',
            entityId: variantId,
            metadata: { productId, before: variantSnapshot(existing) },
         })
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ deleted: true })
   } catch (error) {
      console.error(ADMIN_VARIANT_DELETE_2, error)
      return NextResponse.json(
         { message: VARIANT_DELETE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
