'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { STOREFRONT_MESSAGE_NAMESPACE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { useCity } from '@/state/City'
import { MapPinIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { AddressModal } from './address-modal'

/** «ارسال به {city}» trigger shown in the non-sticky navigation row at every viewport. */
export function LocationSelector({
   className,
}: Readonly<{ className?: string }>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.cityModal)
   const { city } = useCity()
   const [open, setOpen] = useState(false)

   return (
      <>
         <ButtonBase
            type="button"
            onClick={() => {
               setOpen(true)
            }}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={t('triggerAria', { city })}
            className={cn(
               'inline-flex h-10 whitespace-nowrap items-center gap-1.5 rounded-xl px-2 text-2xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground',
               className
            )}
         >
            <MapPinIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="inline-flex min-w-0 items-center gap-1">
               <span>{t('deliverTo')}</span>
               <span className="truncate font-bold text-foreground">
                  {city}
               </span>
            </span>
         </ButtonBase>
         <AddressModal
            isOpen={open}
            onClose={() => {
               setOpen(false)
            }}
         />
      </>
   )
}
