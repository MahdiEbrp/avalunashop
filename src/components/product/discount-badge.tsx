import {
   DISCOUNT_PERCENT_MAX,
   STOREFRONT_MESSAGE_NAMESPACE,
   STORE_LOCALE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'

const faDigits = new Intl.NumberFormat(STORE_LOCALE, { useGrouping: false })

/**
 * The round crimson discount badge laid over product images. `percent` is a
 * rounded 0–100 number (see `discountPercentOf`).
 */
export function DiscountBadge({
   percent,
   className,
}: Readonly<{
   percent: number
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   if (!Number.isFinite(percent) || percent <= 0) return null
   const safe = Math.min(DISCOUNT_PERCENT_MAX, Math.round(percent))

   return (
      <span
         className={cn(
            'inline-flex items-center gap-0.5 rounded-md bg-digikala px-2 py-0.5 text-2xs font-bold leading-5 text-white shadow-sm',
            className
         )}
      >
         {faDigits.format(safe)}
         {t('percentSign')}
      </span>
   )
}
