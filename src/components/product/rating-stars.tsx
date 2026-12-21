import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { StarIcon } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import type { CSSProperties } from 'react'

const STRING_SIZE_MD = 'md' as const
const MATH_MIN_MATH_MAX_AVERAGE_5 = 5
const PERCENT_SCALE = 100
const STRING_CONST_STAR_SIZE_S = 'sm' as const
const H_3_5_W_3_5 = 'h-3.5 w-3.5' as const
const H_4_W_4 = 'h-4 w-4' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_rating_stars' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const faDigits = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
   useGrouping: false,
   minimumFractionDigits: 1,
   maximumFractionDigits: 1,
})
const faCount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * Five-star rating with fractional fill. The fill layer is absolutely clipped
 * to `average/5`, so 4.3 renders as four full stars and a 30%-filled fifth.
 */
export function RatingStars({
   average,
   count,
   size = STRING_SIZE_MD,
   className,
}: Readonly<{
   /** 0–5. Non-finite/overflowing values are clamped. */
   average: number
   /** When given, renders «(count)» next to the number. */
   count?: number
   size?: 'sm' | 'md'
   className?: string
}>) {
   const safeAverage = Number.isFinite(average)
      ? Math.min(MATH_MIN_MATH_MAX_AVERAGE_5, Math.max(0, average))
      : 0
   const fillPercent =
      (safeAverage / MATH_MIN_MATH_MAX_AVERAGE_5) * PERCENT_SCALE
   const star = size === STRING_CONST_STAR_SIZE_S ? H_3_5_W_3_5 : H_4_W_4

   const formatFillPercentLine70 = () => {
      const formatted = `${fillPercent}%` as const
      return formatted
   }
   return (
      <span
         className={cn('inline-flex items-center gap-1', className)}
         role="img"
         aria-label={runtimeT('formatLine40', {
            value0: faDigits.format(safeAverage),
         })}
      >
         <span className="relative inline-flex">
            <span className="flex gap-0.5 text-warning/60">
               {Array.from({ length: 5 }, (_, index) => (
                  <StarIcon
                     key={index}
                     aria-hidden="true"
                     className={cn(star, 'fill-warning/20 text-warning/60')}
                     strokeWidth={1.5}
                  />
               ))}
            </span>
            <span
               aria-hidden="true"
               className="absolute inset-y-0 start-0 w-(--fill) overflow-hidden"
               style={{ '--fill': formatFillPercentLine70() } as CSSProperties}
            >
               <span className="flex gap-0.5 text-warning">
                  {Array.from({ length: 5 }, (_, index) => (
                     <StarIcon
                        key={index}
                        className={cn(star, 'fill-warning text-warning')}
                        strokeWidth={1.5}
                     />
                  ))}
               </span>
            </span>
         </span>
         <span className="text-xs font-semibold tabular-nums text-warning-foreground">
            {faDigits.format(safeAverage)}
         </span>
         {typeof count === 'number' ? (
            <span className="text-2xs tabular-nums text-muted-foreground">
               {runtimeT('textLine73')}
               {faCount.format(count)}
               {runtimeT('textLine74')}
            </span>
         ) : null}
      </span>
   )
}
