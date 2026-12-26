import { getPriceBreakdown } from '@/lib/price'
import { productPath } from '@/lib/product-url'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { ProductSummary } from '@/types/product'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

import { DeliveryTag } from './delivery-tag'
import { DiscountBadge } from './discount-badge'
import { PriceTag } from './price-tag'
import { RatingStars } from './rating-stars'
import { WishlistHeart } from './wishlist-heart'

const CONST_LOW_STOCK_IN_STOCK__5 = 5

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_product_card' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const faDigits = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * Digikala-style product card. The whole surface is a link to the PDP; the
 * wishlist heart is a sibling client island, never an interactive button
 * nested inside the image link.
 */
export function ProductCard({
   product,
   className,
   eager = false,
}: Readonly<{
   product: ProductSummary
   className?: string
   /** Above-the-fold images skip lazy loading. */
   eager?: boolean
}>) {
   const breakdown = getPriceBreakdown(product.price, product.discount)
   const image = product.images[0] ?? null
   const inStock = product.isAvailable && product.stock > 0
   const lowStock = inStock && product.stock <= CONST_LOW_STOCK_IN_STOCK__5

   const formatProductsBrandLine93 = () => {
      const formatted =
         `/products?brand=${encodeURIComponent(product.brand?.title ?? '')}` as const
      return formatted
   }
   return (
      <div
         className={cn(
            'group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow duration-200 hover:shadow-lift',
            className
         )}
      >
         <Link
            href={productPath(product.id, product.title, product.slug)}
            className="relative block aspect-square overflow-hidden bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={product.title}
         >
            {image ? (
               <Image
                  src={image}
                  alt={product.title}
                  fill
                  sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, (min-width: 640px) 25vw, 50vw"
                  className="object-contain p-2 transition-transform duration-300 motion-safe:group-hover:scale-105"
                  priority={eager}
               />
            ) : (
               <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                  {runtimeT('textLine59')}
               </span>
            )}
            {inStock && breakdown.discountPercent > 0 ? (
               <DiscountBadge
                  percent={breakdown.discountPercent}
                  className="absolute start-2 top-2"
               />
            ) : null}
            {inStock && product.isFastDelivery ? (
               <DeliveryTag
                  isFastDelivery
                  className="absolute bottom-2 start-2"
               />
            ) : null}
         </Link>
         <div className="absolute end-2 top-2 z-10">
            <WishlistHeart
               productId={product.id}
               productTitle={product.title}
            />
         </div>

         <div className="flex flex-1 flex-col gap-1 p-2 md:p-3">
            {product.brand?.title ? (
               <Link
                  href={formatProductsBrandLine93()}
                  className="w-fit text-2xs font-medium text-muted-foreground transition-colors hover:text-digikala"
               >
                  {product.brand.title}
               </Link>
            ) : null}
            <Link
               href={productPath(product.id, product.title, product.slug)}
               className="line-clamp-2 min-h-10 text-xs font-medium leading-5 text-card-foreground transition-colors hover:text-digikala md:text-sm"
            >
               {product.title}
            </Link>

            {product.rating && product.rating.count > 0 ? (
               <RatingStars
                  average={product.rating.average}
                  count={product.rating.count}
                  size="sm"
               />
            ) : null}

            <div className="mt-auto pt-2">
               {inStock ? (
                  <PriceTag
                     price={breakdown.price}
                     discount={breakdown.discount}
                     size="sm"
                     className="items-end"
                  />
               ) : (
                  <span className="text-xs font-semibold text-muted-foreground">
                     {runtimeT('textLine116')}
                  </span>
               )}
               {lowStock ? (
                  <p className="mt-1 text-xs font-semibold text-crimson">
                     {runtimeT('textLine121')}
                     {faDigits.format(product.stock)}
                     {runtimeT('textLine122')}
                  </p>
               ) : null}
            </div>
         </div>
      </div>
   )
}
