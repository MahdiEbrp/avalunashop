'use client'

import { JalaliRangeCalendar } from '@/components/admin/dashboard/jalali-range-calendar'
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
import {
   Popover,
   PopoverContent,
   PopoverTrigger,
} from '@/components/ui/popover'
import { parseIsoDate, toFaDigits } from '@/lib/dashboard-range'
import { toLatinDigits } from '@/lib/digits'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import { format as formatJalali } from 'date-fns-jalali'
import { faIR } from 'date-fns-jalali/locale'
import {
   CalendarDaysIcon,
   CheckIcon,
   ChevronDownIcon,
   XIcon,
} from 'lucide-react'
import { createTranslator } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { type ReactNode, useState } from 'react'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_ORDERS = 'adminOrders' as const
const NEWEST = 'newest' as const
const D_MMMM_YYYY = 'd MMMM yyyy' as const
const USER_ID = 'userId' as const
const STRING_CONST_QUERY_SET_QUERY = 'q' as const
const NUMBER = 'number' as const
const FROM = 'from' as const
const STRING_CONST_TO_SET_TO_USE_S = 'to' as const
const MIN_PAYABLE = 'minPayable' as const
const MAX_PAYABLE = 'maxPayable' as const
const IS_PAID = 'isPaid' as const
const SORT = 'sort' as const
const ADMIN_ORDERS_2 = '/admin/orders' as const
const FILTERS_TITLE = 'filtersTitle' as const
const FILTER_USER_NAME = 'filterUserName' as const
const FILTER_USER_NAME_PLACEHOLDER = 'filterUserNamePlaceholder' as const
const FILTER_ORDER_NUMBER = 'filterOrderNumber' as const
const FILTER_ORDER_NUMBER_PLACEHOLDER = 'filterOrderNumberPlaceholder' as const
const FILTER_PAYMENT = 'filterPayment' as const
const FILTER_PAYMENT_ALL = 'filterPaymentAll' as const
const FILTER_PAYMENT_PAID = 'filterPaymentPaid' as const
const FILTER_PAYMENT_PENDING = 'filterPaymentPending' as const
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

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_orders_components_filters' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const ordersT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_ORDERS,
})

const ALL = '__all__'
const SORTS = new Set(['newest', 'highest_payable', 'lowest_payable'])
const PAID_FILTERS = new Set(['true', 'false'])

const normalizeSort = (raw: string | null): string =>
   raw && SORTS.has(raw) ? raw : NEWEST
const normalizePaid = (raw: string | null): string =>
   raw && PAID_FILTERS.has(raw) ? raw : ALL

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

const dayLabel = (iso: string | undefined): string | null => {
   const date = parseIsoDate(iso)

   return date
      ? toFaDigits(formatJalali(date, D_MMMM_YYYY, { locale: faIR }))
      : null
}

/** «۱ آذر ۱۴۰۵ – ۵ آذر ۱۴۰۵» for the trigger; falls back to partial labels. */
function jalaliRangeLabel(from?: string, to?: string): string | null {
   const fromLabel = dayLabel(from)
   const toLabel = dayLabel(to)
   const formatFromLabelToLabelLine128 = () => {
      const formatted = `${fromLabel} – ${toLabel}` as const
      return formatted
   }
   if (fromLabel && toLabel) return formatFromLabelToLabelLine128()
   if (fromLabel) return runtimeT('formatLine87', { value0: fromLabel })
   if (toLabel) return runtimeT('formatLine88', { value0: toLabel })

   return null
}

/**
 * URL-driven filter bar: every choice lives in the query string so the
 * server component page can filter with Prisma directly. Payment/sort push
 * immediately; text/date/amount fields apply on submit. The JSON twin of
 * this contract is `/api/admin/orders`.
 */
export function OrderFilters() {
   const router = useRouter()
   const searchParams = useSearchParams()
   /* Deep links like /admin/orders?userId=… keep working through every push. */
   const userId = searchParams.get(USER_ID) ?? undefined

   const [query, setQuery] = useState(
      searchParams.get(STRING_CONST_QUERY_SET_QUERY) ?? ''
   )
   const [number, setNumber] = useState(searchParams.get(NUMBER) ?? '')
   const [from, setFrom] = useState(searchParams.get(FROM) ?? '')
   const [to, setTo] = useState(
      searchParams.get(STRING_CONST_TO_SET_TO_USE_S) ?? ''
   )
   const [minPayable, setMinPayable] = useState(
      searchParams.get(MIN_PAYABLE) ?? ''
   )
   const [maxPayable, setMaxPayable] = useState(
      searchParams.get(MAX_PAYABLE) ?? ''
   )
   const [dateRangeOpen, setDateRangeOpen] = useState(false)

   const payment = normalizePaid(searchParams.get(IS_PAID))
   const sort = normalizeSort(searchParams.get(SORT))
   const rangeLabel = jalaliRangeLabel(from, to)
   /* Active (non-default) filters count — a userId deep link scopes the list
      but is not a filter, so it does not count. */
   const activeCount =
      [
         STRING_CONST_QUERY_SET_QUERY,
         NUMBER,
         FROM,
         STRING_CONST_TO_SET_TO_USE_S,
         MIN_PAYABLE,
         MAX_PAYABLE,
      ].filter((key) => searchParams.get(key)).length +
      (payment === ALL ? 0 : 1) +
      (sort === NEWEST ? 0 : 1)

   function push(next: Record<string, string | undefined>) {
      const params = new URLSearchParams()
      const merged: Record<string, string | undefined> = {
         userId,
         q: query.trim() || undefined,
         number: digits(number),
         from: from || undefined,
         to: to || undefined,
         isPaid: payment === ALL ? undefined : payment,
         sort: sort === NEWEST ? undefined : sort,
         minPayable: digits(minPayable),
         maxPayable: digits(maxPayable),
         ...next,
      }
      for (const [key, value] of Object.entries(merged)) {
         if (value) params.set(key, value)
      }
      const qs = params.toString()
      const formatAdminOrdersLine189 = () => {
         const formatted = `/admin/orders?${qs}` as const
         return formatted
      }
      router.push(qs ? formatAdminOrdersLine189() : ADMIN_ORDERS_2)
   }

   function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault()
      push({})
   }

   return (
      <form onSubmit={onSubmit}>
         <FiltersCard title={ordersT(FILTERS_TITLE)} activeCount={activeCount}>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
               <Field label={ordersT(FILTER_USER_NAME)}>
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     placeholder={ordersT(FILTER_USER_NAME_PLACEHOLDER)}
                     aria-label={ordersT(FILTER_USER_NAME)}
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={ordersT(FILTER_ORDER_NUMBER)}>
                  <Input
                     value={number}
                     onChange={(event) => {
                        setNumber(event.target.value)
                     }}
                     placeholder={ordersT(FILTER_ORDER_NUMBER_PLACEHOLDER)}
                     aria-label={ordersT(FILTER_ORDER_NUMBER)}
                     inputMode="numeric"
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={ordersT(FILTER_PAYMENT)}>
                  <Select
                     value={payment}
                     onValueChange={(value) => {
                        push({ isPaid: value === ALL ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={ordersT(FILTER_PAYMENT)}
                     >
                        <SelectValue placeholder={ordersT(FILTER_PAYMENT)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {ordersT(FILTER_PAYMENT_ALL)}
                        </SelectItem>
                        <SelectItem value="true">
                           {ordersT(FILTER_PAYMENT_PAID)}
                        </SelectItem>
                        <SelectItem value="false">
                           {ordersT(FILTER_PAYMENT_PENDING)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={ordersT(FILTER_SORT)}>
                  <Select
                     value={sort}
                     onValueChange={(value) => {
                        push({ sort: value === NEWEST ? undefined : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={ordersT(FILTER_SORT)}
                     >
                        <SelectValue placeholder={ordersT(FILTER_SORT)} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value="newest">
                           {ordersT(SORT_NEWEST)}
                        </SelectItem>
                        <SelectItem value="highest_payable">
                           {ordersT(SORT_HIGHEST)}
                        </SelectItem>
                        <SelectItem value="lowest_payable">
                           {ordersT(SORT_LOWEST)}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={ordersT(FILTER_DATE_RANGE)} className="col-span-2">
                  <Popover open={dateRangeOpen} onOpenChange={setDateRangeOpen}>
                     <PopoverTrigger asChild>
                        <Button
                           variant="outline"
                           type="button"
                           aria-label={ordersT(FILTER_DATE_RANGE)}
                           aria-expanded={dateRangeOpen}
                           className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm font-normal shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        >
                           <span
                              className={cn(
                                 'flex min-w-0 items-center gap-2 truncate',
                                 !rangeLabel && 'text-muted-foreground'
                              )}
                           >
                              <CalendarDaysIcon
                                 className="h-4 w-4 shrink-0"
                                 aria-hidden="true"
                              />
                              <span className="truncate tabular-nums">
                                 {rangeLabel ??
                                    ordersT(FILTER_DATE_RANGE_PLACEHOLDER)}
                              </span>
                           </span>
                           <ChevronDownIcon
                              className={cn(
                                 'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                                 dateRangeOpen && 'rotate-180'
                              )}
                              aria-hidden="true"
                           />
                        </Button>
                     </PopoverTrigger>
                     <PopoverContent align="start" className="w-auto p-2">
                        <JalaliRangeCalendar
                           fromIso={from || undefined}
                           toIso={to || undefined}
                           onApply={(fromIso, toIso) => {
                              setFrom(fromIso)
                              setTo(toIso)
                              setDateRangeOpen(false)
                           }}
                        />
                     </PopoverContent>
                  </Popover>
               </Field>

               <Field label={ordersT(FILTER_AMOUNT_MIN)}>
                  <Input
                     type="number"
                     min={0}
                     inputMode="numeric"
                     value={minPayable}
                     onChange={(event) => {
                        setMinPayable(event.target.value)
                     }}
                     placeholder={ordersT(FILTER_AMOUNT_PLACEHOLDER)}
                     aria-label={ordersT(FILTER_AMOUNT_MIN)}
                     className="h-10"
                  />
               </Field>

               <Field label={ordersT(FILTER_AMOUNT_MAX)}>
                  <Input
                     type="number"
                     min={0}
                     inputMode="numeric"
                     value={maxPayable}
                     onChange={(event) => {
                        setMaxPayable(event.target.value)
                     }}
                     placeholder={ordersT(FILTER_AMOUNT_PLACEHOLDER)}
                     aria-label={ordersT(FILTER_AMOUNT_MAX)}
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
                     setMinPayable('')
                     setMaxPayable('')
                     const formatAdminOrdersUserIdLine375 = () => {
                        const formatted =
                           `/admin/orders?userId=${userId}` as const
                        return formatted
                     }
                     router.push(
                        userId
                           ? formatAdminOrdersUserIdLine375()
                           : ADMIN_ORDERS_2
                     )
                  }}
               >
                  <XIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {ordersT(FILTER_CLEAR)}
               </Button>
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {ordersT(FILTER_APPLY)}
               </Button>
            </div>
         </FiltersCard>
      </form>
   )
}
