import { resolveEffectiveSale, summarizeVariantsForCard } from '@/lib/variants'
import type { ProductWithIncludes } from '@/types/prisma'
import type { ProductSummary, RatingSummary } from '@/types/product'

/**
 * The variant slice a product card needs: effective price/stock plus the
 * option values behind the size/colour chips and the price range.
 * Spread into every public product query that feeds `toProductSummary`.
 */
export const VARIANT_CARD_INCLUDE = {
   variants: {
      select: {
         price: true,
         discount: true,
         stock: true,
         isAvailable: true,
         optionValues: {
            select: {
               optionValue: {
                  select: {
                     value: true,
                     colorCode: true,
                     sortOrder: true,
                     option: { select: { title: true, sortOrder: true } },
                  },
               },
            },
         },
      },
   },
} as const

/**
 * Narrow a full Prisma product (with brand/categories) to the card view
 * model. Ratings arrive separately from the batched groupBy query.
 *
 * Price/stock are resolved through `resolveEffectiveSale`: variant products
 * show the cheapest variant's price and the summed available stock, so a card
 * never advertises a price or stock the shop cannot actually sell. The
 * `variantSummary` carries the rest of what a richer card shows — axes,
 * buyable price range, highest discount — and is omitted entirely for
 * variant-less products so their cards (and direct quick-add) stay as before.
 */
export function toProductSummary(
   product: ProductWithIncludes,
   rating?: RatingSummary | null
): ProductSummary {
   const base = {
      price: product.price,
      discount: product.discount,
      stock: product.stock,
      isAvailable: product.isAvailable,
   }
   const sale = resolveEffectiveSale(base, product.variants)
   const variantSummary = summarizeVariantsForCard(base, product.variants)
   return {
      id: product.id,
      title: product.title,
      slug: product.slug ?? null,
      description: product.description,
      brand: product.brand
         ? {
              id: product.brand.id,
              title: product.brand.title,
              logo: product.brand.logo,
           }
         : null,
      categories: product.categories.map((category) => ({
         id: category.id,
         title: category.title,
         description: category.description ?? null,
      })),
      price: sale.price,
      discount: sale.discount,
      isAvailable: sale.isAvailable,
      isFastDelivery: product.isFastDelivery,
      stock: sale.stock,
      images: product.images,
      rating: rating ?? undefined,
      ...(variantSummary.count > 0 ? { variantSummary } : {}),
   }
}
