'use client'

import { FiltersCard } from '@/components/admin/filters-card'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import messages from '@/message/fa.json'
import { CheckIcon, XIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { type ReactNode, useState } from 'react'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_BRANDS = 'adminBrands' as const
const TITLE = 'title' as const
const WITH = 'with' as const
const WITHOUT = 'without' as const
const Q_CONST_QUERY_SET_QUERY = 'q' as const
const PRODUCTS = 'products' as const
const SORT = 'sort' as const
const ADMIN_BRANDS_2 = '/admin/brands' as const
const FILTERS_TITLE = 'filtersTitle' as const
const FILTER_SEARCH_LABEL = 'filterSearchLabel' as const
const FILTER_SEARCH_PLACEHOLDER = 'filterSearchPlaceholder' as const
const FILTER_PRODUCTS = 'filterProducts' as const
const FILTER_PRODUCTS_ALL = 'filterProductsAll' as const
const FILTER_PRODUCTS_WITH = 'filterProductsWith' as const
const FILTER_PRODUCTS_WITHOUT = 'filterProductsWithout' as const
const FILTER_SORT = 'filterSort' as const
const SORT_TITLE = 'sortTitle' as const
const SORT_PRODUCTS = 'sortProducts' as const
const FILTER_CLEAR = 'filterClear' as const
const FILTER_APPLY = 'filterApply' as const

const brandsT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_BRANDS,
})

const ALL = '__all__'
const SORTS = new Set(['title', 'products'])

const normalizeSort = (raw: string | null): string =>
   raw && SORTS.has(raw) ? raw : TITLE
const normalizeProducts = (raw: string | null): string =>
   raw === WITH || raw === WITHOUT ? raw : ALL

/** Label-over-control field — the label is part of the hit target. */
function Field({
   label,
   children,
}: Readonly<{ label: string; children: ReactNode }>) {
   return (
      <label className="block">
         <span className="mb-1.5 block text-2xs leading-4 font-medium text-muted-foreground">
            {label}
         </span>
         {children}
      </label>
   )
}

/**
 * URL-driven filter bar for the brands list: every choice lives in the
 * query string so the server component page can filter and paginate
 * directly. Text applies on submit; the selects push immediately.
 */
export function BrandFilters() {
   const router = useRouter()
   const searchParams = useSearchParams()
   const [query, setQuery] = useState(
      searchParams.get(Q_CONST_QUERY_SET_QUERY) ?? ''
   )

   const products = normalizeProducts(searchParams.get(PRODUCTS))
   const sort = normalizeSort(searchParams.get(SORT))
   const activeCount =
      (searchParams.get(Q_CONST_QUERY_SET_QUERY) ? 1 : 0) +
      (products === ALL ? 0 : 1) +
      (sort === TITLE ? 0 : 1)

   function push(next: Record<string, string | undefined>) {
      const params = new URLSearchParams()
      const merged: Record<string, string | undefined> = {
         q: query.trim() || undefined,
         products: products === ALL ? undefined : products,
         sort: sort === TITLE ? undefined : sort,
         ...next,
      }
      for (const [key, value] of Object.entries(merged)) {
         if (value) params.set(key, value)
      }
      const qs = params.toString()
      const formatAdminBrandsQs = () => {
         const formatted = `/admin/brands?${qs}` as const
         return formatted
      }
      router.push(qs ? formatAdminBrandsQs() : ADMIN_BRANDS_2)
   }

   function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault()
      push({})
   }

   return (
      <form onSubmit={onSubmit}>
         <FiltersCard title={brandsT(FILTERS_TITLE)} activeCount={activeCount}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-3">
               <Field label={brandsT(FILTER_SEARCH_LABEL)}>
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     placeholder={brandsT(FILTER_SEARCH_PLACEHOLDER)}
                     aria-label={brandsT(FILTER_SEARCH_LABEL)}
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={brandsT(FILTER_PRODUCTS)}>
                  <Select
                     value={products}
                     onValueChange={(value) => {
                        push({ products: value === ALL ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={brandsT(FILTER_PRODUCTS)}
                     >
                        <SelectValue placeholder={brandsT(FILTER_PRODUCTS)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {brandsT(FILTER_PRODUCTS_ALL)}
                        </SelectItem>
                        <SelectItem value="with">
                           {brandsT(FILTER_PRODUCTS_WITH)}
                        </SelectItem>
                        <SelectItem value="without">
                           {brandsT(FILTER_PRODUCTS_WITHOUT)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={brandsT(FILTER_SORT)}>
                  <Select
                     value={sort}
                     onValueChange={(value) => {
                        push({ sort: value === TITLE ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={brandsT(FILTER_SORT)}
                     >
                        <SelectValue placeholder={brandsT(FILTER_SORT)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value="title">
                           {brandsT(SORT_TITLE)}
                        </SelectItem>
                        <SelectItem value="products">
                           {brandsT(SORT_PRODUCTS)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>
            </div>

            {/* Footer: actions */}
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-3">
               <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                     setQuery('')
                     router.push(ADMIN_BRANDS_2)
                  }}
               >
                  <XIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {brandsT(FILTER_CLEAR)}
               </Button>
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {brandsT(FILTER_APPLY)}
               </Button>
            </div>
         </FiltersCard>
      </form>
   )
}
