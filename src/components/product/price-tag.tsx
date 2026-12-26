import { getPriceBreakdown } from '@/lib/price'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const STRING_SIZE_MD = 'md' as const
const TEXT_2XS = 'text-2xs' as const
const TEXT_SM = 'text-sm' as const
const TEXT_XS = 'text-xs' as const
const TEXT_BASE_MD_TEXT_LG = 'text-base md:text-lg' as const
const TEXT_XL_MD_TEXT_3XL = 'text-xl md:text-3xl' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_price_tag' as const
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

const toman = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * Price display: struck-through shelf price + bold final price, or only the
 * final price when there is no discount. Both variant sizes used on cards and
 * the PDP buy box.
 */
export function PriceTag({
   price,
   discount = 0,
   maxFinalPrice,
   size = STRING_SIZE_MD,
   className,
}: Readonly<{
   /** Integer Toman, shelf price before discount. */
   price: number
   /** Integer Toman, absolute discount (defaults to none). */
   discount?: number
   /**
    * Highest buyable variant final price. When it exceeds the (cheapest)
    * final price the tag renders «از X تا Y تومان» instead of pretending
    * every variant costs the cheapest one's price.
    */
   maxFinalPrice?: number
   size?: 'sm' | 'md' | 'lg'
   className?: string
}>) {
   const breakdown = getPriceBreakdown(price, discount)
   const hasDiscount = breakdown.discount > 0
   const hasRange =
      typeof maxFinalPrice === 'number' &&
      Number.isFinite(maxFinalPrice) &&
      maxFinalPrice > breakdown.finalPrice

   const sizeClasses = {
      sm: { old: TEXT_2XS, final: TEXT_SM },
      md: { old: TEXT_XS, final: TEXT_BASE_MD_TEXT_LG },
      lg: { old: TEXT_SM, final: TEXT_XL_MD_TEXT_3XL },
   }[size]

   return (
      <span className={cn('inline-flex flex-col items-end gap-0.5', className)}>
         {hasDiscount ? (
            <span
               className={cn(
                  'tabular-nums text-muted-foreground line-through decoration-1',
                  sizeClasses.old
               )}
            >
               {toman.format(breakdown.price)}
            </span>
         ) : null}
         <span
            className={cn(
               'font-extrabold tabular-nums leading-none text-foreground',
               sizeClasses.final
            )}
         >
            {hasRange ? (
               <>
                  <span className="me-1 text-2xs font-medium text-muted-foreground">
                     {cardT('priceFrom')}
                  </span>
                  {toman.format(breakdown.finalPrice)}
                  <span className="mx-1 text-2xs font-medium text-muted-foreground">
                     {cardT('priceTo')}
                  </span>
                  {toman.format(Math.floor(maxFinalPrice))}
               </>
            ) : (
               toman.format(breakdown.finalPrice)
            )}
            <span className="ms-1 text-2xs font-medium text-muted-foreground">
               {runtimeT('textLine53')}
            </span>
         </span>
      </span>
   )
}
