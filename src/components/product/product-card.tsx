import { BrandMark } from '@/components/brand-mark'
import { getPriceBreakdown } from '@/lib/price'
import { productPath } from '@/lib/product-url'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { CardVariantAxis, ProductSummary } from '@/types/product'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'

import { CardQuickAdd } from './card-quick-add'
import { DeliveryTag } from './delivery-tag'
import { DiscountBadge } from './discount-badge'
import { PriceTag } from './price-tag'
import { RatingStars } from './rating-stars'
import { WishlistHeart } from './wishlist-heart'

const LOW_STOCK_THRESHOLD = 5
/** Axes shown on a card; a third axis is summarised by the variant count. */
const MAX_CARD_AXES = 2
/** Chips per axis before the «+N» overflow chip. */
const MAX_AXIS_CHIPS = 4

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_product_card' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const cardT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: 'productCard',
})

const faDigits = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * One variant axis as a single chip row: «سایز: ۴۰ ۴۱ ۴۲ +۲».
 *
 * A value no buyable variant offers is struck through, not hidden — the
 * shopper learns the size exists. Colour values carry their swatch dot.
 * The row never wraps (mobile cards are half a screen wide); overflow is
 * the «+N» chip, and the PDP remains the place to see every value.
 */
function VariantAxisRow({ axis }: Readonly<{ axis: CardVariantAxis }>) {
   const shown = axis.values.slice(0, MAX_AXIS_CHIPS)
   const overflow = axis.values.length - shown.length
   return (
      <span className="flex min-w-0 items-center gap-1">
         <span className="shrink-0 text-2xs text-muted-foreground">
            {axis.title}
         </span>
         {shown.map((entry) => (
            <span
               key={entry.value}
               className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-2xs font-medium leading-4 text-secondary-foreground',
                  !entry.available &&
                     'text-muted-foreground line-through opacity-70'
               )}
            >
               {entry.colorCode ? (
                  <span
                     aria-hidden="true"
                     className="h-2.5 w-2.5 shrink-0 rounded-full border border-border bg-(--swatch)"
                     style={{ '--swatch': entry.colorCode } as CSSProperties}
                  />
               ) : null}
               {entry.value}
            </span>
         ))}
         {overflow > 0 ? (
            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-2xs font-medium leading-4 text-muted-foreground">
               {cardT('moreValues', { count: faDigits.format(overflow) })}
            </span>
         ) : null}
      </span>
   )
}

/** Brand • category line; height reserved even when both are absent. */
function BrandCategoryLine({ product }: Readonly<{ product: ProductSummary }>) {
   const category = product.categories[0] ?? null
   return (
      <span className="flex min-h-4 min-w-0 items-center gap-1 text-2xs font-medium text-muted-foreground">
         {product.brand?.title ? (
            <Link
               href={`/products?brand=${encodeURIComponent(product.brand.title)}`}
               className="flex min-w-0 items-center gap-1.5 truncate transition-colors hover:text-digikala"
            >
               <BrandMark
                  title={product.brand.title}
                  logo={product.brand.logo}
                  className="size-5 rounded-md"
               />
               <span className="truncate">{product.brand.title}</span>
            </Link>
         ) : null}
         {product.brand?.title && category ? (
            <span aria-hidden="true">•</span>
         ) : null}
         {category ? (
            <Link
               href={`/products?category=${encodeURIComponent(category.title)}`}
               className="truncate transition-colors hover:text-digikala"
            >
               {category.title}
            </Link>
         ) : null}
      </span>
   )
}

/**
 * One reserved stock line. Priority: out > low > some variants out > in
 * stock — the most decision-relevant fact wins the single line.
 */
function StockLine({
   product,
   inStock,
   someVariantsOut,
}: Readonly<{
   product: ProductSummary
   inStock: boolean
   someVariantsOut: boolean
}>) {
   let content: ReactNode
   if (inStock && product.stock <= LOW_STOCK_THRESHOLD) {
      content = (
         <span className="text-crimson">
            {runtimeT('textLine121')}
            {faDigits.format(product.stock)}
            {runtimeT('textLine122')}
         </span>
      )
   } else if (inStock && someVariantsOut) {
      content = (
         <span className="text-muted-foreground">
            {cardT('someVariantsUnavailable')}
         </span>
      )
   } else if (inStock) {
      content = (
         <span className="text-muted-foreground">{cardT('inStock')}</span>
      )
   } else {
      content = (
         <span className="text-muted-foreground">
            {runtimeT('textLine116')}
         </span>
      )
   }
   let dotClass = 'bg-success'
   if (!inStock) dotClass = 'bg-muted-foreground/50'
   else if (product.stock <= LOW_STOCK_THRESHOLD) dotClass = 'bg-crimson'
   return (
      <span className="flex min-h-4 items-center gap-1.5 text-2xs font-semibold">
         <span
            aria-hidden="true"
            className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotClass)}
         />
         {content}
      </span>
   )
}

/**
 * Digikala-style product card. The image and title link to the PDP; the
 * wishlist heart and quick-add are sibling client islands, never interactive
 * elements nested inside a link.
 *
 * Richer than a title+price tile: brand/category line, rating, variant axes
 * as chips (sold-out values struck), variant count, buyable price range,
 * best-variant discount badge, stock state (in / low / some variants out /
 * out) and a quick-add that only adds directly when no variant choice is
 * required. Every block reserves its height so a mixed grid — variant and
 * variant-less, rated and unrated — keeps prices and buttons aligned.
 */
export function ProductCard({
   product,
   className,
   eager = false,
   onWishlistChange,
}: Readonly<{
   product: ProductSummary
   className?: string
   /** Above-the-fold images skip lazy loading. */
   eager?: boolean
   onWishlistChange?: (active: boolean) => void
}>) {
   const breakdown = getPriceBreakdown(product.price, product.discount)
   const image = product.images[0] ?? null
   const inStock = product.isAvailable && product.stock > 0
   const summary = product.variantSummary
   const hasVariants = (summary?.count ?? 0) > 0
   const pdpHref = productPath(product.id, product.title, product.slug)

   /* The badge is the best buyable variant's discount; «تا» appears only
      when that beats the cheapest variant's own percent, so a single-price
      product never claims a range it does not have. */
   const badgePercent = Math.max(
      breakdown.discountPercent,
      summary?.maxDiscountPercent ?? 0
   )
   const badgeUpTo = badgePercent > breakdown.discountPercent

   const someVariantsOut =
      hasVariants &&
      inStock &&
      (summary?.availableCount ?? 0) < (summary?.count ?? 0)

   return (
      <div
         className={cn(
            'group relative flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-card transition duration-200 hover:border-foreground/15 motion-safe:hover:-translate-y-0.5 hover:shadow-lift',
            className
         )}
      >
         <Link
            href={pdpHref}
            className="relative block aspect-4/3 overflow-hidden bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            aria-label={product.title}
         >
            {image ? (
               <Image
                  src={image}
                  alt={product.title}
                  fill
                  sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, (min-width: 640px) 25vw, 50vw"
                  className={cn(
                     'object-contain p-3 transition duration-500 motion-safe:group-hover:scale-105',
                     !inStock && 'opacity-60 saturate-50'
                  )}
                  priority={eager}
               />
            ) : (
               <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                  {runtimeT('textLine59')}
               </span>
            )}
            {inStock && badgePercent > 0 ? (
               <DiscountBadge
                  percent={badgePercent}
                  upTo={badgeUpTo}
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
               onWishlistChange={onWishlistChange}
            />
         </div>

         <div className="flex flex-1 flex-col gap-1 p-3">
            <span className="flex min-h-4 items-center justify-between gap-1">
               <BrandCategoryLine product={product} />
               {product.rating && product.rating.count > 0 ? (
                  <RatingStars
                     average={product.rating.average}
                     count={product.rating.count}
                     size="sm"
                  />
               ) : null}
            </span>

            <Link
               href={pdpHref}
               className="line-clamp-2 min-h-8 text-xs font-semibold leading-4 text-card-foreground transition-colors hover:text-digikala md:min-h-10 md:text-sm md:leading-5"
            >
               {product.title}
            </Link>

            {/* Variant axes + count — height reserved for variant-less cards. */}
            <span className="flex min-h-5 items-center gap-1.5 overflow-hidden">
               {hasVariants ? (
                  <>
                     {(summary?.axes ?? [])
                        .slice(0, MAX_CARD_AXES)
                        .map((axis) => (
                           <VariantAxisRow key={axis.title} axis={axis} />
                        ))}
                     <span className="shrink-0 text-2xs text-muted-foreground">
                        {cardT('variantCount', {
                           count: faDigits.format(summary?.count ?? 0),
                        })}
                     </span>
                  </>
               ) : null}
            </span>

            <div className="mt-auto flex flex-col gap-1.5 border-t border-border/70 pt-2">
               <span className="flex min-h-8 items-end justify-between gap-1">
                  <StockLine
                     product={product}
                     inStock={inStock}
                     someVariantsOut={someVariantsOut}
                  />
                  {inStock ? (
                     <PriceTag
                        price={breakdown.price}
                        discount={breakdown.discount}
                        maxFinalPrice={summary?.maxFinalPrice}
                        size="sm"
                        className="items-end"
                     />
                  ) : null}
               </span>
               <CardQuickAdd product={product} pdpHref={pdpHref} />
            </div>
         </div>
      </div>
   )
}
