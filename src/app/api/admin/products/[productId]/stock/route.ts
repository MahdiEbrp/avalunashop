import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { variantStockTotal } from '@/lib/variants'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

/**
 * Stock counts only — the انباردار endpoint.
 *
 * Guarded by `inventory:write`, not `products:write`, so a warehouse keeper
 * can correct counts without being able to touch price, name or publication
 * (the product PATCH still requires `products:write`). Two shapes:
 *
 * - `{ stock }` for a product without variants;
 * - `{ variantStocks: [{ variantId, stock }] }` for one with variants, where
 *   the product total is re-derived as the sum of active variant stocks —
 *   the same mirror rule the product form enforces.
 *
 * Sending the wrong shape is a named 400, never a silent partial write.
 */
const stockSchema = z.object({
   stock: z.number().int().min(0).max(1_000_000).optional(),
   variantStocks: z
      .array(
         z.object({
            variantId: z.string().min(1),
            stock: z.number().int().min(0).max(1_000_000),
         })
      )
      .min(1)
      .max(200)
      .optional(),
})

async function PATCHImpl(
   req: Request,
   { params }: Readonly<{ params: Promise<{ productId: string }> }>
) {
   const actor = await requirePermission(req, 'inventory', 'write')
   if (!actor) return forbidden()

   const { productId } = await params
   try {
      const input = stockSchema.parse(await req.json())
      const product = await prisma.product.findUnique({
         where: { id: productId },
         select: {
            id: true,
            stock: true,
            variants: {
               select: { id: true, stock: true, isAvailable: true },
            },
         },
      })
      if (!product) return getErrorResponse(404, 'PRODUCT_NOT_FOUND')

      const hasVariants = product.variants.length > 0
      if (hasVariants && !input.variantStocks) {
         return getErrorResponse(400, 'VARIANT_STOCKS_REQUIRED')
      }
      if (!hasVariants && input.stock === undefined) {
         return getErrorResponse(400, 'STOCK_REQUIRED')
      }

      const nextStock = await prisma.$transaction(async (tx) => {
         let total: number
         if (hasVariants && input.variantStocks) {
            const known = new Set(product.variants.map((v) => v.id))
            for (const entry of input.variantStocks) {
               if (!known.has(entry.variantId)) {
                  throw new Error('UNKNOWN_VARIANT')
               }
               await tx.productVariant.update({
                  where: { id: entry.variantId },
                  data: { stock: entry.stock },
               })
            }
            const remaining = await tx.productVariant.findMany({
               where: { productId },
               select: { stock: true, isAvailable: true },
            })
            total = variantStockTotal(remaining)
            await tx.product.update({
               where: { id: productId },
               data: { stock: total },
            })
         } else {
            total = input.stock ?? product.stock
            await tx.product.update({
               where: { id: productId },
               data: { stock: total },
            })
         }
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: 'PRODUCT_UPDATE',
            entityType: 'Product',
            entityId: productId,
            changes: { stock: { from: product.stock, to: total } },
            metadata: { inventoryOnly: true },
         })
         return total
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ status: 'updated', stock: nextStock })
   } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
         return getErrorResponse(400, 'INVALID_STOCK', error as ZodError)
      }
      if (error instanceof Error && error.message === 'UNKNOWN_VARIANT') {
         return getErrorResponse(400, 'UNKNOWN_VARIANT')
      }
      console.error('[ADMIN_PRODUCT_STOCK]', error)
      return getErrorResponse(500, 'Internal error')
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
