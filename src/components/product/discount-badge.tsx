import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   DISCOUNT_PERCENT_MAX,
   STOREFRONT_MESSAGE_NAMESPACE,
   STORE_LOCALE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'

const DISCOUNT_UP_TO = 'discountUpTo' as const

const faDigits = new Intl.NumberFormat(STORE_LOCALE, { useGrouping: false })

/**
 * The round crimson discount badge laid over product images. `percent` is a
 * rounded 0–100 number (see `discountPercentOf`).
 */
export function DiscountBadge({
   percent,
   upTo = false,
   className,
}: Readonly<{
   percent: number
   /** «تا ٪…» — the percent is the best variant's, not every variant's. */
   upTo?: boolean
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   const cardT = useTranslations(MESSAGE_NAMESPACE.productCard)
   if (!Number.isFinite(percent) || percent <= 0) return null
   const safe = Math.min(DISCOUNT_PERCENT_MAX, Math.round(percent))

   return (
      <span
         className={cn(
            'inline-flex items-center gap-0.5 rounded-md bg-digikala px-2 py-0.5 text-2xs font-bold leading-5 text-digikala-foreground shadow-sm',
            className
         )}
      >
         {upTo ? <span>{cardT(DISCOUNT_UP_TO)}</span> : null}
         {faDigits.format(safe)}
         {t('percentSign')}
      </span>
   )
}
