import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { RatingSummary } from '@/types/product'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import Link from 'next/link'

import { RatingStars } from './rating-stars'

const REVIEWS = '#reviews' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_product_title_block' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * PDP title block: brand eyebrow, the product h1, the rating row linking to
 * the reviews section, and the short description lead. Server component.
 */
export function ProductTitleBlock({
   brand,
   title,
   rating,
   reviewsHref = REVIEWS,
   reviewsLabel,
   className,
}: Readonly<{
   brand?: { id: string; title: string } | null
   title: string
   rating?: RatingSummary | null
   reviewsHref?: string
   reviewsLabel?: string
   className?: string
}>) {
   const formatProductsBrandLine38 = () => {
      const formatted =
         `/products?brand=${encodeURIComponent(brand?.title ?? '')}` as const
      return formatted
   }
   return (
      <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
         {brand?.title ? (
            <Link
               href={formatProductsBrandLine38()}
               className="w-fit text-xs font-semibold text-digikala transition-opacity hover:opacity-80"
            >
               {brand.title}
            </Link>
         ) : null}
         <h1 className="text-lg font-bold leading-7 text-foreground md:text-2xl md:leading-9">
            {title}
         </h1>
         {rating && rating.count > 0 ? (
            <a
               href={reviewsHref}
               className="inline-flex w-fit items-center gap-2 transition-opacity hover:opacity-80"
            >
               <RatingStars average={rating.average} size="sm" />
               <span className="text-xs text-muted-foreground underline-offset-2 hover:underline">
                  {reviewsLabel ??
                     runtimeT('formatLine45', { value0: rating.count })}
               </span>
            </a>
         ) : null}
      </div>
   )
}
