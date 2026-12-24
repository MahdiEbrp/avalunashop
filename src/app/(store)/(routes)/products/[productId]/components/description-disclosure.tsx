'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { useState } from 'react'

const TEXT_LENGTH_240 = 240

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_products_productId_components_description_disclosure' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/** «توضیحات محصول» — clamped to three lines with a toggle. */
export function DescriptionDisclosure({
   text,
   className,
}: Readonly<{
   text: string
   className?: string
}>) {
   const [expanded, setExpanded] = useState(false)

   return (
      <div
         className={cn(
            'text-xs leading-7 text-muted-foreground md:text-sm',
            className
         )}
      >
         <p className={cn('whitespace-pre-line', !expanded && 'line-clamp-3')}>
            {text}
         </p>
         {text.length > TEXT_LENGTH_240 ? (
            <ButtonBase
               type="button"
               aria-expanded={expanded}
               onClick={() => {
                  setExpanded((value) => !value)
               }}
               className="mt-1 inline-flex items-center gap-1 text-2xs font-bold text-digikala transition hover:text-crimson"
            >
               {expanded
                  ? runtimeT('messageLine37')
                  : runtimeT('messageLine37_2')}
               {expanded ? (
                  <ChevronUpIcon className="h-4 w-4" aria-hidden="true" />
               ) : (
                  <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
               )}
            </ButtonBase>
         ) : null}
      </div>
   )
}
