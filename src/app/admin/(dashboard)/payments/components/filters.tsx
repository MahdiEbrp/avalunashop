'use client'

import { FiltersCard } from '@/components/admin/filters-card'
import { JalaliDateRangeField } from '@/components/admin/shared/jalali-date-range-field'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { toLatinDigits } from '@/lib/digits'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import { CheckIcon, XIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { type ReactNode, useState } from 'react'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_PAYMENTS = 'adminPayments' as const
const NEWEST = 'newest' as const
const STRING_CONST_QUERY_SET_QUERY = 'q' as const
const NUMBER = 'number' as const
const FROM = 'from' as const
const STRING_CONST_TO_SET_TO_USE_S = 'to' as const
const MIN_AMOUNT = 'minAmount' as const
const MAX_AMOUNT = 'maxAmount' as const
const STATUS = 'status' as const
const SORT = 'sort' as const
const ADMIN_PAYMENTS_2 = '/admin/payments' as const
const FILTERS_TITLE = 'filtersTitle' as const
const FILTER_USER_NAME = 'filterUserName' as const
const FILTER_USER_NAME_PLACEHOLDER = 'filterUserNamePlaceholder' as const
const FILTER_NUMBER = 'filterNumber' as const
const FILTER_NUMBER_PLACEHOLDER = 'filterNumberPlaceholder' as const
const FILTER_STATUS = 'filterStatus' as const
const FILTER_STATUS_ALL = 'filterStatusAll' as const
const STATUS_PROCESSING = 'statusProcessing' as const
const STATUS_PAID = 'statusPaid' as const
const STATUS_FAILED = 'statusFailed' as const
const STATUS_DENIED = 'statusDenied' as const
const FILTER_SORT = 'filterSort' as const
const SORT_NEWEST = 'sortNewest' as const
const SORT_HIGHEST = 'sortHighest' as const
const SORT_LOWEST = 'sortLowest' as const
const FILTER_DATE_RANGE = 'filterDateRange' as const
const FILTER_DATE_RANGE_PLACEHOLDER = 'filterDateRangePlaceholder' as const
const FILTER_AMOUNT_MIN = 'filterAmountMin' as const
const FILTER_AMOUNT_PLACEHOLDER = 'filterAmountPlaceholder' as const
const FILTER_AMOUNT_MAX = 'filterAmountMax' as const
const FILTER_CLEAR = 'filterClear' as const
const FILTER_APPLY = 'filterApply' as const

const paymentsT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_PAYMENTS,
})

const ALL = '__all__'
const SORTS = new Set(['newest', 'highest_payable', 'lowest_payable'])
const STATUS_FILTERS = new Set(['Processing', 'Paid', 'Failed', 'Denied'])

const normalizeSort = (raw: string | null): string =>
   raw && SORTS.has(raw) ? raw : NEWEST
const normalizeStatus = (raw: string | null): string =>
   raw && STATUS_FILTERS.has(raw) ? raw : ALL

/** Persian/Arabic keyboard digits → ASCII; empty stays empty. */
const digits = (value: string): string | undefined => {
   const normalized = toLatinDigits(value).trim()

   return normalized || undefined
}

/** Label-over-control field — the label is part of the hit target. */
function Field({
   label,
   children,
   className,
}: Readonly<{ label: string; children: ReactNode; className?: string }>) {
   return (
      <label className={cn('block', className)}>
         <span className="mb-1.5 block text-2xs leading-4 font-medium text-muted-foreground">
            {label}
         </span>
         {children}
      </label>
   )
}

/**
 * URL-driven filter bar: every choice lives in the query string so the
 * server component page can filter with Prisma directly. Payment/sort push
 * immediately; text/date/amount fields apply on submit.
 */
export function PaymentFilters() {
   const router = useRouter()
   const searchParams = useSearchParams()
   const [query, setQuery] = useState(
      searchParams.get(STRING_CONST_QUERY_SET_QUERY) ?? ''
   )
   const [number, setNumber] = useState(searchParams.get(NUMBER) ?? '')
   const [from, setFrom] = useState(searchParams.get(FROM) ?? '')
   const [to, setTo] = useState(
      searchParams.get(STRING_CONST_TO_SET_TO_USE_S) ?? ''
   )
   const [minAmount, setMinAmount] = useState(
      searchParams.get(MIN_AMOUNT) ?? ''
   )
   const [maxAmount, setMaxAmount] = useState(
      searchParams.get(MAX_AMOUNT) ?? ''
   )

   const status = normalizeStatus(searchParams.get(STATUS))
   const sort = normalizeSort(searchParams.get(SORT))
   const activeCount =
      [
         STRING_CONST_QUERY_SET_QUERY,
         NUMBER,
         FROM,
         STRING_CONST_TO_SET_TO_USE_S,
         MIN_AMOUNT,
         MAX_AMOUNT,
      ].filter((key) => searchParams.get(key)).length +
      (status === ALL ? 0 : 1) +
      (sort === NEWEST ? 0 : 1)

   function push(next: Record<string, string | undefined>) {
      const params = new URLSearchParams()
      const merged: Record<string, string | undefined> = {
         q: query.trim() || undefined,
         number: digits(number),
         from: from || undefined,
         to: to || undefined,
         status: status === ALL ? undefined : status,
         sort: sort === NEWEST ? undefined : sort,
         minAmount: digits(minAmount),
         maxAmount: digits(maxAmount),
         ...next,
      }
      for (const [key, value] of Object.entries(merged)) {
         if (value) params.set(key, value)
      }
      const qs = params.toString()
      const formatAdminPaymentsLine183 = () => {
         const formatted = `/admin/payments?${qs}` as const
         return formatted
      }
      router.push(qs ? formatAdminPaymentsLine183() : ADMIN_PAYMENTS_2)
   }

   function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault()
      push({})
   }

   return (
      <form onSubmit={onSubmit}>
         <FiltersCard
            title={paymentsT(FILTERS_TITLE)}
            activeCount={activeCount}
         >
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
               <Field label={paymentsT(FILTER_USER_NAME)}>
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     placeholder={paymentsT(FILTER_USER_NAME_PLACEHOLDER)}
                     aria-label={paymentsT(FILTER_USER_NAME)}
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={paymentsT(FILTER_NUMBER)}>
                  <Input
                     value={number}
                     onChange={(event) => {
                        setNumber(event.target.value)
                     }}
                     placeholder={paymentsT(FILTER_NUMBER_PLACEHOLDER)}
                     aria-label={paymentsT(FILTER_NUMBER)}
                     inputMode="numeric"
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={paymentsT(FILTER_STATUS)}>
                  <Select
                     value={status}
                     onValueChange={(value) => {
                        push({ status: value === ALL ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={paymentsT(FILTER_STATUS)}
                     >
                        <SelectValue placeholder={paymentsT(FILTER_STATUS)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {paymentsT(FILTER_STATUS_ALL)}
                        </SelectItem>
                        <SelectItem value="Processing">
                           {paymentsT(STATUS_PROCESSING)}
                        </SelectItem>
                        <SelectItem value="Paid">
                           {paymentsT(STATUS_PAID)}
                        </SelectItem>
                        <SelectItem value="Failed">
                           {paymentsT(STATUS_FAILED)}
                        </SelectItem>
                        <SelectItem value="Denied">
                           {paymentsT(STATUS_DENIED)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={paymentsT(FILTER_SORT)}>
                  <Select
                     value={sort}
                     onValueChange={(value) => {
                        push({ sort: value === NEWEST ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={paymentsT(FILTER_SORT)}
                     >
                        <SelectValue placeholder={paymentsT(FILTER_SORT)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value="newest">
                           {paymentsT(SORT_NEWEST)}
                        </SelectItem>
                        <SelectItem value="highest_payable">
                           {paymentsT(SORT_HIGHEST)}
                        </SelectItem>
                        <SelectItem value="lowest_payable">
                           {paymentsT(SORT_LOWEST)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field
                  label={paymentsT(FILTER_DATE_RANGE)}
                  className="col-span-2"
               >
                  <JalaliDateRangeField
                     value={{ from: from || null, to: to || null }}
                     onChange={({ from: nextFrom, to: nextTo }) => {
                        setFrom(nextFrom ?? '')
                        setTo(nextTo ?? '')
                     }}
                     label={paymentsT(FILTER_DATE_RANGE)}
                     placeholder={paymentsT(FILTER_DATE_RANGE_PLACEHOLDER)}
                     clearable
                     allowPartial
                     triggerClassName="min-h-10 w-full"
                  />
               </Field>

               <Field label={paymentsT(FILTER_AMOUNT_MIN)}>
                  <Input
                     type="number"
                     min={0}
                     inputMode="numeric"
                     value={minAmount}
                     onChange={(event) => {
                        setMinAmount(event.target.value)
                     }}
                     placeholder={paymentsT(FILTER_AMOUNT_PLACEHOLDER)}
                     aria-label={paymentsT(FILTER_AMOUNT_MIN)}
                     className="h-10"
                  />
               </Field>

               <Field label={paymentsT(FILTER_AMOUNT_MAX)}>
                  <Input
                     type="number"
                     min={0}
                     inputMode="numeric"
                     value={maxAmount}
                     onChange={(event) => {
                        setMaxAmount(event.target.value)
                     }}
                     placeholder={paymentsT(FILTER_AMOUNT_PLACEHOLDER)}
                     aria-label={paymentsT(FILTER_AMOUNT_MAX)}
                     className="h-10"
                  />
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
                     setNumber('')
                     setFrom('')
                     setTo('')
                     setMinAmount('')
                     setMaxAmount('')
                     router.push(ADMIN_PAYMENTS_2)
                  }}
               >
                  <XIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {paymentsT(FILTER_CLEAR)}
               </Button>
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {paymentsT(FILTER_APPLY)}
               </Button>
            </div>
         </FiltersCard>
      </form>
   )
}
