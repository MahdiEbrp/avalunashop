import type { LocalCartItem } from '@/lib/cart'
import {
   PERSIAN_SEGMENTER_LOCALE,
   STOREFRONT_MESSAGE_NAMESPACE,
} from '@/lib/storefront-constants'
import messages from '@/message/fa.json'
import type { CartTotals, MiniCartData, MiniCartLine } from '@/types/cart'
import { createTranslator } from 'next-intl'

const CART_ROUTE = '/cart'
const VARIANT_TITLE_KEY = 'variantTitle'
const miniCartT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: STOREFRONT_MESSAGE_NAMESPACE.miniCart,
})

/**
 * Pure cart math shared by the header badge, the mini cart and the cart page.
 * Lines without a product snapshot (server cart still syncing) are skipped —
 * never rendered as ₹0 placeholders.
 */

/**
 * Unit price/discount of a cart line: the variant's override when present,
 * otherwise the product's own price. A variant discount can never exceed its
 * effective price (same clamp as `resolveVariantSale` on the server).
 *
 * Exported because the cart page rows and the checkout summary render the
 * same variant-aware unit price. The parameter is the structural subset both
 * `LocalCartItem` and the checkout's looser `CartLine` satisfy.
 */
export function lineUnitSale(item: {
   product?: { price?: number | null; discount?: number | null } | null
   variant?: { price?: number | null; discount?: number | null } | null
}): { price: number; discount: number } {
   const product = item.product
   const variant = item.variant
   /* Same rule as `resolveVariantPriceDiscount`: an explicit variant
      price is final — the product discount inherits only together with
      an inherited (null) variant price, never stacked on top. */
   const price = variant?.price ?? product?.price ?? 0
   const discount =
      variant?.discount ?? (variant?.price == null ? product?.discount : 0) ?? 0
   const safePrice = Math.max(0, Math.floor(price || 0))
   const safeDiscount = Math.min(
      safePrice,
      Math.max(0, Math.floor(discount || 0))
   )
   return { price: safePrice, discount: safeDiscount }
}

export function buildMiniCart(
   items: readonly LocalCartItem[],
   cartHref = CART_ROUTE
): MiniCartData {
   const lines: MiniCartLine[] = []
   let itemsCount = 0
   let subtotal = 0
   let discountTotal = 0

   for (const item of items) {
      const product = item.product
      const quantity =
         Number.isFinite(item.count) && item.count > 0
            ? Math.floor(item.count)
            : 0
      if (!product || quantity === 0) continue

      const { price: unitPrice, discount: unitDiscount } = lineUnitSale(item)
      const lineTotal = (unitPrice - unitDiscount) * quantity
      const variant = item.variant

      itemsCount += quantity
      subtotal += lineTotal
      discountTotal += unitDiscount * quantity

      lines.push({
         productId: item.productId,
         productTitle: product.title,
         variantId: item.variantId ?? null,
         title: variant?.title
            ? miniCartT(VARIANT_TITLE_KEY, {
                 title: product.title,
                 variant: variant.title,
              })
            : product.title,
         image: variant?.image || product.images?.[0] || null,
         unitPrice,
         unitDiscount,
         quantity,
         lineTotal,
         isAvailable: true,
      })
   }

   return {
      lines,
      itemsCount,
      subtotal,
      discountTotal,
      cartHref,
      checkoutHref: undefined,
   }
}

export function buildCartTotals(items: readonly LocalCartItem[]): CartTotals {
   let itemsCount = 0
   let grossTotal = 0
   let discountTotal = 0

   for (const item of items) {
      const product = item.product
      const quantity =
         Number.isFinite(item.count) && item.count > 0
            ? Math.floor(item.count)
            : 0
      if (!product || quantity === 0) continue

      const { price: unitPrice, discount: unitDiscount } = lineUnitSale(item)
      itemsCount += quantity
      grossTotal += unitPrice * quantity
      discountTotal += unitDiscount * quantity
   }

   return {
      itemsCount,
      grossTotal,
      discountTotal,
      payableTotal: grossTotal - discountTotal,
   }
}
