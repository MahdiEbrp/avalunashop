'use client'

import { MESSAGE_NAMESPACE, PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'

interface Details {
   videoUrl?: string | null
   weightGrams?: number | null
   packagedWeightGrams?: number | null
   preparationDays?: number | null
}
const faDigits = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export function ProductExtras({ product }: Readonly<{ product: Details }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   return (
      <>
         {product.videoUrl ? (
            <video
               className="mt-4 w-full rounded-lg"
               controls
               preload="none"
               aria-label={t('productVideo')}
               src={product.videoUrl}
            >
               <track kind="captions" />
            </video>
         ) : null}
         <div className="mt-4 space-y-2 text-sm text-muted-foreground">
            {product.weightGrams == null ? null : (
               <p>
                  {t('weightDisplay', {
                     weight: faDigits.format(product.weightGrams),
                  })}
               </p>
            )}
            {product.packagedWeightGrams == null ? null : (
               <p>
                  {t('packagedWeightDisplay', {
                     weight: faDigits.format(product.packagedWeightGrams),
                  })}
               </p>
            )}
            {product.preparationDays == null ? null : (
               <p>
                  {product.preparationDays === 0
                     ? t('readyToShip')
                     : t('preparationDisplay', {
                          days: faDigits.format(product.preparationDays),
                       })}
               </p>
            )}
         </div>
      </>
   )
}
