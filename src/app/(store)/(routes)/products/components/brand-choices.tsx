'use client'

import { Checkbox } from '@/components/admin/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSyncedState } from '@/hooks/use-synced-state'
import { parseBrandSelection } from '@/lib/brand-selection'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'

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
            aria-label="جست‌وجوی برند"
            value={query}
            onChange={(event) => {
               setQuery(event.target.value)
            }}
         />
         {(more ? matching : matching.slice(0, 8)).map((brand) => (
            <label key={brand.id} className="flex min-h-10 items-center gap-2">
               <Checkbox
                  checked={ids.includes(brand.id)}
                  onCheckedChange={(checked) => {
                     const next = checked
                        ? [...new Set([...ids, brand.id])].slice(0, 20)
                        : ids.filter((id) => id !== brand.id)
                     setValue(next.join(','))
                     const url = new URLSearchParams(params.toString())
                     url.delete('brand')
                     if (next.length > 0) url.set('brand', next.join(','))
                     url.delete('page')
                     router.replace(
                        url.size > 0 ? `${pathname}?${url}` : pathname,
                        { scroll: false }
                     )
                  }}
               />
               <span>{brand.title}</span>
               {brand.productCount !== undefined && (
                  <span className="ms-auto text-xs tabular-nums text-muted-foreground">
                     {brand.productCount.toLocaleString('fa-IR')}
                  </span>
               )}
            </label>
         ))}
         {matching.length > 8 && (
            <Button
               variant="ghost"
               type="button"
               aria-expanded={more}
               onClick={() => {
                  setMore((current) => !current)
               }}
            >
               {more ? 'نمایش کمتر' : 'بیشتر…'}
            </Button>
         )}
      </div>
   )
}
