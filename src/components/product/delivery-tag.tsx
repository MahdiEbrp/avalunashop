import {
   DELIVERY_TAG_VARIANTS,
   STOREFRONT_MESSAGE_NAMESPACE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { TruckIcon, ZapIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

/**
 * Delivery classification from catalog data, without a guaranteed arrival time.
 */
export function DeliveryTag({
   isFastDelivery = false,
   className,
   variant = DELIVERY_TAG_VARIANTS.tag,
}: Readonly<{
   isFastDelivery?: boolean
   className?: string
   /** `tag` = compact pill for cards; `row` = icon + text line for the PDP. */
   variant?: 'tag' | 'row'
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.pdp)
   if (variant === DELIVERY_TAG_VARIANTS.row) {
      return (
         <span
            className={cn(
               'inline-flex items-center gap-1.5 text-xs text-foreground',
               className
            )}
         >
            <ZapIcon
               aria-hidden="true"
               className={cn(
                  'h-4 w-4',
                  isFastDelivery
                     ? 'fill-warning text-warning'
                     : 'text-muted-foreground'
               )}
            />
            {isFastDelivery ? t('deliveryFastInfo') : t('deliveryStandardInfo')}
         </span>
      )
   }

   if (!isFastDelivery) return null

   return (
      <span
         className={cn(
            'inline-flex items-center gap-1 rounded-md bg-warning-soft px-1.5 py-0.5 text-xs font-bold leading-4 text-warning-foreground ring-1 ring-inset ring-warning/40',
            className
         )}
      >
         <TruckIcon className="h-3 w-3" aria-hidden="true" />
         {t('techFastDelivery')}
      </span>
   )
}
