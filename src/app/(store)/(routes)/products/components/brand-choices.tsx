'use client'

import { Checkbox } from '@/components/admin/ui/checkbox'
import { Button } from '@/components/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { useSyncedState } from '@/hooks/use-synced-state'
import { parseBrandSelection } from '@/lib/brand-selection'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'

const MORE_MATCHING_MATCHING_SL_8 = 8
const NEW_SET_IDS_BRAND_ID_SLIC_20 = 20
const COMMA_SEPARATOR = ',' as const
const BRAND = 'brand' as const
const PAGE = 'page' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_products_components_brand_choices' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export function BrandChoices({
   brands,
   selected,
}: Readonly<{
   brands: { id: string; title: string; productCount?: number }[]
   selected?: string
}>) {
   const router = useRouter()
   const pathname = usePathname()
   const params = useSearchParams()
   const [value, setValue] = useSyncedState(selected ?? '')
   const [query, setQuery] = useState('')
   const [more, setMore] = useState(false)
   const ids = parseBrandSelection(value)
   const matching = brands.filter((brand) => brand.title.includes(query))
   return (
      <div className="space-y-1">
         <ControlInput
            className="mb-2 h-10 rounded-xl border-transparent bg-secondary px-3.5 shadow-none transition-colors focus-visible:bg-accent focus-visible:ring-0"
            aria-label={runtimeT('aria_labelLine29')}
            value={query}
            onChange={(event) => {
               setQuery(event.target.value)
            }}
         />
         {(more
            ? matching
            : matching.slice(0, MORE_MATCHING_MATCHING_SL_8)
         ).map((brand) => (
            <label
               key={brand.id}
               className={cn(
                  'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 text-sm transition-colors hover:bg-secondary',
                  ids.includes(brand.id) &&
                     'bg-accent font-semibold text-accent-foreground hover:bg-accent'
               )}
            >
               <Checkbox
                  checked={ids.includes(brand.id)}
                  onCheckedChange={(checked) => {
                     const next = checked
                        ? [...new Set([...ids, brand.id])].slice(
                             0,
                             NEW_SET_IDS_BRAND_ID_SLIC_20
                          )
                        : ids.filter((id) => id !== brand.id)
                     setValue(next.join(COMMA_SEPARATOR))
                     const url = new URLSearchParams(params.toString())
                     url.delete(BRAND)
                     if (next.length > 0)
                        url.set(BRAND, next.join(COMMA_SEPARATOR))
                     url.delete(PAGE)
                     const formatPathnameUrlLine63 = () => {
                        const formatted = `${pathname}?${url}` as const
                        return formatted
                     }
                     router.replace(
                        url.size > 0 ? formatPathnameUrlLine63() : pathname,
                        { scroll: false }
                     )
                  }}
               />
               <span>{brand.title}</span>
               {brand.productCount !== undefined && (
                  <span className="ms-auto shrink-0 rounded-full bg-secondary px-2 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
                     {brand.productCount.toLocaleString(PERSIAN_REGION_LOCALE)}
                  </span>
               )}
            </label>
         ))}
         {matching.length > MORE_MATCHING_MATCHING_SL_8 && (
            <Button
               variant="ghost"
               className="mt-1 min-h-10 w-full"
               type="button"
               aria-expanded={more}
               onClick={() => {
                  setMore((current) => !current)
               }}
            >
               {more ? runtimeT('messageLine71') : runtimeT('messageLine71_2')}
            </Button>
         )}
      </div>
   )
}
