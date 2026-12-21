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
const ADMIN_CODES = 'adminCodes' as const
const NEWEST = 'newest' as const
const Q_CONST_QUERY_SET_QUERY = 'q' as const
const STATUS = 'status' as const
const SORT = 'sort' as const
const ADMIN_CODES_2 = '/admin/codes' as const
const FILTERS_TITLE = 'filtersTitle' as const
const FILTER_SEARCH_LABEL = 'filterSearchLabel' as const
const FILTER_SEARCH_PLACEHOLDER = 'filterSearchPlaceholder' as const
const FILTER_STATUS = 'filterStatus' as const
const FILTER_STATUS_ALL = 'filterStatusAll' as const
const FILTER_STATUS_ACTIVE = 'filterStatusActive' as const
const FILTER_STATUS_UPCOMING = 'filterStatusUpcoming' as const
const FILTER_STATUS_EXPIRED = 'filterStatusExpired' as const
const FILTER_STATUS_EXHAUSTED = 'filterStatusExhausted' as const
const FILTER_SORT = 'filterSort' as const
const SORT_NEWEST = 'sortNewest' as const
const SORT_PERCENT_DESC = 'sortPercentDesc' as const
const SORT_PERCENT_ASC = 'sortPercentAsc' as const
const FILTER_CLEAR = 'filterClear' as const
const FILTER_APPLY = 'filterApply' as const

const codesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CODES,
})

const ALL = '__all__'
const SORTS = new Set(['newest', 'percent_desc', 'percent_asc'])
const STATUSES = new Set(['active', 'upcoming', 'expired', 'exhausted'])

const normalizeSort = (raw: string | null): string =>
   raw && SORTS.has(raw) ? raw : NEWEST
const normalizeStatus = (raw: string | null): string =>
   raw && STATUSES.has(raw) ? raw : ALL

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
 * URL-driven filter bar for the discount codes list: every choice lives in
 * the query string so the server component page can filter and paginate
 * directly. Text applies on submit; the selects push immediately.
 */
export function CodeFilters() {
   const router = useRouter()
   const searchParams = useSearchParams()
   const [query, setQuery] = useState(
      searchParams.get(Q_CONST_QUERY_SET_QUERY) ?? ''
   )

   const status = normalizeStatus(searchParams.get(STATUS))
   const sort = normalizeSort(searchParams.get(SORT))
   const activeCount =
      (searchParams.get(Q_CONST_QUERY_SET_QUERY) ? 1 : 0) +
      (status === ALL ? 0 : 1) +
      (sort === NEWEST ? 0 : 1)

   function push(next: Record<string, string | undefined>) {
      const params = new URLSearchParams()
      const merged: Record<string, string | undefined> = {
         q: query.trim() || undefined,
         status: status === ALL ? undefined : status,
         sort: sort === NEWEST ? undefined : sort,
         ...next,
      }
      for (const [key, value] of Object.entries(merged)) {
         if (value) params.set(key, value)
      }
      const qs = params.toString()
      const formatAdminCodesQs = () => {
         const formatted = `/admin/codes?${qs}` as const
         return formatted
      }
      router.push(qs ? formatAdminCodesQs() : ADMIN_CODES_2)
   }

   function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault()
      push({})
   }

   return (
      <form onSubmit={onSubmit}>
         <FiltersCard title={codesT(FILTERS_TITLE)} activeCount={activeCount}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-3">
               <Field label={codesT(FILTER_SEARCH_LABEL)}>
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     placeholder={codesT(FILTER_SEARCH_PLACEHOLDER)}
                     aria-label={codesT(FILTER_SEARCH_LABEL)}
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={codesT(FILTER_STATUS)}>
                  <Select
                     value={status}
                     onValueChange={(value) => {
                        push({ status: value === ALL ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={codesT(FILTER_STATUS)}
                     >
                        <SelectValue placeholder={codesT(FILTER_STATUS)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {codesT(FILTER_STATUS_ALL)}
                        </SelectItem>
                        <SelectItem value="active">
                           {codesT(FILTER_STATUS_ACTIVE)}
                        </SelectItem>
                        <SelectItem value="upcoming">
                           {codesT(FILTER_STATUS_UPCOMING)}
                        </SelectItem>
                        <SelectItem value="expired">
                           {codesT(FILTER_STATUS_EXPIRED)}
                        </SelectItem>
                        <SelectItem value="exhausted">
                           {codesT(FILTER_STATUS_EXHAUSTED)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={codesT(FILTER_SORT)}>
                  <Select
                     value={sort}
                     onValueChange={(value) => {
                        push({ sort: value === NEWEST ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={codesT(FILTER_SORT)}
                     >
                        <SelectValue placeholder={codesT(FILTER_SORT)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value="newest">
                           {codesT(SORT_NEWEST)}
                        </SelectItem>
                        <SelectItem value="percent_desc">
                           {codesT(SORT_PERCENT_DESC)}
                        </SelectItem>
                        <SelectItem value="percent_asc">
                           {codesT(SORT_PERCENT_ASC)}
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
                     router.push(ADMIN_CODES_2)
                  }}
               >
                  <XIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {codesT(FILTER_CLEAR)}
               </Button>
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {codesT(FILTER_APPLY)}
               </Button>
            </div>
         </FiltersCard>
      </form>
   )
}
