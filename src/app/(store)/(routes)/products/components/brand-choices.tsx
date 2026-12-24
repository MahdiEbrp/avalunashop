'use client'

import { Checkbox } from '@/components/admin/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSyncedState } from '@/hooks/use-synced-state'
import { parseBrandSelection } from '@/lib/brand-selection'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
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
      <div className="space-y-3">
         <Input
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
            <label key={brand.id} className="flex min-h-10 items-center gap-2">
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
                  <span className="ms-auto text-xs tabular-nums text-muted-foreground">
                     {brand.productCount.toLocaleString(PERSIAN_REGION_LOCALE)}
                  </span>
               )}
            </label>
         ))}
         {matching.length > MORE_MATCHING_MATCHING_SL_8 && (
            <Button
               variant="ghost"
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
