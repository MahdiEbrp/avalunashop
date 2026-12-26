import config from '@/config/site'
import { STOREFRONT_MESSAGE_NAMESPACE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { ShoppingBagIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

/**
 * The آوالونا شاپ wordmark: bag glyph + logotype. No raster asset exists, so
 * the mark is pure inline SVG/CSS and scales losslessly.
 */
export function Logo({
   className,
   showText = true,
   compactOnMobile = false,
}: Readonly<{
   className?: string
   showText?: boolean
   compactOnMobile?: boolean
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   return (
      <Link
         href="/"
         aria-label={config.name}
         className={cn(
            'inline-flex shrink-0 items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg',
            className
         )}
      >
         <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-digikala text-digikala-foreground md:h-10 md:w-10"
         >
            <ShoppingBagIcon
               className="h-5 w-5 md:h-6 md:w-6"
               strokeWidth={2.2}
            />
         </span>
         {showText ? (
            <span
               className={cn(
                  'flex flex-col leading-none',
                  compactOnMobile && 'hidden sm:flex'
               )}
            >
               <span className="text-lg font-black tracking-normal text-foreground md:text-2xl">
                  {config.name}
               </span>
               <span className="mt-1 text-xs font-medium text-muted-foreground md:text-xs">
                  {t('logoSubtitle')}
               </span>
            </span>
         ) : null}
      </Link>
   )
}
