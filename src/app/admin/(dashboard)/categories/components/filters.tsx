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
const ADMIN_CATEGORIES = 'adminCategories' as const
const DEFAULT = 'default' as const
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const WITH = 'with' as const
const WITHOUT = 'without' as const
const Q_CONST_QUERY_SET_QUERY = 'q' as const
const STATUS = 'status' as const
const PRODUCTS = 'products' as const
const SORT = 'sort' as const
const ADMIN_CATEGORIES_2 = '/admin/categories' as const
const FILTERS_TITLE = 'filtersTitle' as const
const FILTER_SEARCH_LABEL = 'filterSearchLabel' as const
const FILTER_SEARCH_PLACEHOLDER = 'filterSearchPlaceholder' as const
const FILTER_STATUS = 'filterStatus' as const
const FILTER_STATUS_ALL = 'filterStatusAll' as const
const STATUS_ACTIVE = 'statusActive' as const
const STATUS_INACTIVE = 'statusInactive' as const
const FILTER_PRODUCTS = 'filterProducts' as const
const FILTER_PRODUCTS_ALL = 'filterProductsAll' as const
const FILTER_PRODUCTS_WITH = 'filterProductsWith' as const
const FILTER_PRODUCTS_WITHOUT = 'filterProductsWithout' as const
const FILTER_SORT = 'filterSort' as const
const SORT_DEFAULT = 'sortDefault' as const
const SORT_TITLE = 'sortTitle' as const
const SORT_PRODUCTS = 'sortProducts' as const
const FILTER_CLEAR = 'filterClear' as const
const FILTER_APPLY = 'filterApply' as const

const categoriesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CATEGORIES,
})

const ALL = '__all__'
const SORTS = new Set(['default', 'title', 'products'])

const normalizeSort = (raw: string | null): string =>
   raw && SORTS.has(raw) ? raw : DEFAULT
const normalizeStatus = (raw: string | null): string =>
   raw === ACTIVE || raw === INACTIVE ? raw : ALL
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
 * URL-driven filter bar for the category tree: every choice lives in the
 * query string so the server component page can prune the tree directly.
 * Text applies on submit; the selects push immediately.
 */
export function CategoryFilters() {
   const router = useRouter()
   const searchParams = useSearchParams()
   const [query, setQuery] = useState(
      searchParams.get(Q_CONST_QUERY_SET_QUERY) ?? ''
   )

   const status = normalizeStatus(searchParams.get(STATUS))
   const products = normalizeProducts(searchParams.get(PRODUCTS))
   const sort = normalizeSort(searchParams.get(SORT))
   const activeCount =
      (searchParams.get(Q_CONST_QUERY_SET_QUERY) ? 1 : 0) +
      (status === ALL ? 0 : 1) +
      (products === ALL ? 0 : 1) +
      (sort === DEFAULT ? 0 : 1)

   function push(next: Record<string, string | undefined>) {
      const params = new URLSearchParams()
      const merged: Record<string, string | undefined> = {
         q: query.trim() || undefined,
         status: status === ALL ? undefined : status,
         products: products === ALL ? undefined : products,
         sort: sort === DEFAULT ? undefined : sort,
         ...next,
      }
      for (const [key, value] of Object.entries(merged)) {
         if (value) params.set(key, value)
      }
      const qs = params.toString()
      const formatAdminCategoriesQs = () => {
         const formatted = `/admin/categories?${qs}` as const
         return formatted
      }
      router.push(qs ? formatAdminCategoriesQs() : ADMIN_CATEGORIES_2)
   }

   function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault()
      push({})
   }

   return (
      <form onSubmit={onSubmit}>
         <FiltersCard
            title={categoriesT(FILTERS_TITLE)}
            activeCount={activeCount}
         >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4">
               <Field label={categoriesT(FILTER_SEARCH_LABEL)}>
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     placeholder={categoriesT(FILTER_SEARCH_PLACEHOLDER)}
                     aria-label={categoriesT(FILTER_SEARCH_LABEL)}
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={categoriesT(FILTER_STATUS)}>
                  <Select
                     value={status}
                     onValueChange={(value) => {
                        push({ status: value === ALL ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={categoriesT(FILTER_STATUS)}
                     >
                        <SelectValue placeholder={categoriesT(FILTER_STATUS)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {categoriesT(FILTER_STATUS_ALL)}
                        </SelectItem>
                        <SelectItem value="active">
                           {categoriesT(STATUS_ACTIVE)}
                        </SelectItem>
                        <SelectItem value="inactive">
                           {categoriesT(STATUS_INACTIVE)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={categoriesT(FILTER_PRODUCTS)}>
                  <Select
                     value={products}
                     onValueChange={(value) => {
                        push({ products: value === ALL ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={categoriesT(FILTER_PRODUCTS)}
                     >
                        <SelectValue
                           placeholder={categoriesT(FILTER_PRODUCTS)}
                        />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {categoriesT(FILTER_PRODUCTS_ALL)}
                        </SelectItem>
                        <SelectItem value="with">
                           {categoriesT(FILTER_PRODUCTS_WITH)}
                        </SelectItem>
                        <SelectItem value="without">
                           {categoriesT(FILTER_PRODUCTS_WITHOUT)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={categoriesT(FILTER_SORT)}>
                  <Select
                     value={sort}
                     onValueChange={(value) => {
                        push({ sort: value === DEFAULT ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={categoriesT(FILTER_SORT)}
                     >
                        <SelectValue placeholder={categoriesT(FILTER_SORT)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value="default">
                           {categoriesT(SORT_DEFAULT)}
                        </SelectItem>
                        <SelectItem value="title">
                           {categoriesT(SORT_TITLE)}
                        </SelectItem>
                        <SelectItem value="products">
                           {categoriesT(SORT_PRODUCTS)}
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
                     router.push(ADMIN_CATEGORIES_2)
                  }}
               >
                  <XIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {categoriesT(FILTER_CLEAR)}
               </Button>
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {categoriesT(FILTER_APPLY)}
               </Button>
            </div>
         </FiltersCard>
      </form>
   )
}
