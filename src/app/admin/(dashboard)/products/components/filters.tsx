'use client'

import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { ButtonBase } from '@/components/ui/button-base'
import {
   Popover,
   PopoverContent,
   PopoverTrigger,
} from '@/components/ui/popover'
import { cn, formatter } from '@/lib/utils'
import messages from '@/message/fa.json'
import {
   CheckIcon,
   SearchIcon,
   SlidersHorizontalIcon,
   XIcon,
} from 'lucide-react'
import { createTranslator } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

const FILTER_CLEAR_2 = 'filterClear' as const

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_PRODUCTS = 'adminProducts' as const
const Q_CONST_URL_QUERY_SEARCH_P = 'q' as const
const CATEGORY = 'category' as const
const BRAND = 'brand' as const
const AVAILABILITY = 'availability' as const
const STOCK = 'stock' as const
const DISCOUNT = 'discount' as const
const DISCOUNT_ENABLED_QUERY_VALUE = '1' as const
const PAGE = 'page' as const
const ADMIN_PRODUCTS_2 = '/admin/products' as const
const AVAILABLE = 'available' as const
const FILTER_AVAILABLE = 'filterAvailable' as const
const FILTER_UNAVAILABLE = 'filterUnavailable' as const
const LOW_CURRENT_STOCK_LOW = 'low' as const
const FILTER_STOCK_LOW = 'filterStockLow' as const
const FILTER_STOCK_OUT = 'filterStockOut' as const
const FILTER_DISCOUNTED = 'filterDiscounted' as const
const FILTER_SEARCH_PLACEHOLDER = 'filterSearchPlaceholder' as const
const FILTER_SEARCH_LABEL = 'filterSearchLabel' as const
const FILTER_CLEAR = 'filterClear' as const
const FILTERS = 'filters' as const
const FILTER_CATEGORY = 'filterCategory' as const
const FILTER_ALL = 'filterAll' as const
const FILTER_BRAND = 'filterBrand' as const
const FILTER_AVAILABILITY = 'filterAvailability' as const
const UNAVAILABLE = 'unavailable' as const
const FILTER_STOCK = 'filterStock' as const
const OUT_VALUE_OUT = 'out' as const
const FILTER_DISCOUNT = 'filterDiscount' as const
const DISCOUNTED = 'discounted' as const
const CLEAR_FILTERS = 'clearFilters' as const

const productsT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_PRODUCTS,
})

export interface ProductFilterOption {
   id: string
   title: string
}

interface ProductsFiltersProps {
   categories: ProductFilterOption[]
   brands: ProductFilterOption[]
}

const ALL = '__all__'
const SEARCH_DEBOUNCE_MS = 350

/**
 * The title behind an id. A chip exists only when its parameter does, and every
 * id we are handed came from the same rows the picker renders, so the lookup is
 * total; the id itself is the honest fallback for a link that outlived the row.
 */
function titleOf(options: ProductFilterOption[], id: string): string {
   return options.find((option) => option.id === id)?.title ?? id
}

/** One removable filter, ready to render as a chip. */
interface ActiveChip {
   key: string
   label: string
   /** Clears exactly this filter, leaving the others alone. */
   next: Record<string, string | undefined>
}

/** A single choice in the filters popover, with its own reset. */
function FilterRow({
   label,
   value,
   onChange,
   options,
}: Readonly<{
   label: string
   value: string
   onChange: (next: string) => void
   options: { value: string; label: string }[]
}>) {
   return (
      <div className="flex flex-col gap-1.5">
         <span className="text-muted-foreground text-xs font-medium">
            {label}
         </span>
         <div role="group" aria-label={label} className="flex flex-wrap gap-1">
            {options.map((option) => {
               const active = option.value === value
               return (
                  <ButtonBase
                     key={option.value}
                     type="button"
                     aria-pressed={active}
                     onClick={() => {
                        onChange(option.value)
                     }}
                     className={cn(
                        'inline-flex h-8 items-center gap-1 rounded-sm px-2.5 text-xs transition-colors',
                        active
                           ? 'bg-primary text-primary-foreground font-medium'
                           : 'bg-secondary text-muted-foreground hover:text-foreground'
                     )}
                  >
                     {active ? (
                        <CheckIcon className="size-3.5" aria-hidden />
                     ) : null}
                     {option.label}
                  </ButtonBase>
               )
            })}
         </div>
      </div>
   )
}

/**
 * Search and filters for the products list.
 *
 * Every choice lives in the query string so the server component can filter in
 * Prisma; this component only translates clicks into URLs. Three things
 * changed from the card that used to sit here:
 *
 * 1. Search is always visible and 320px wide. It was the first field of a form
 *    with a submit button, so finding one product took a click and an Enter.
 * 2. The four selects moved into one popover. As a row they took a full line
 *    of height to show four values that are usually «همه».
 * 3. Active filters become chips you can remove one at a time. The only way
 *    back was «پاک‌سازی», which threw away all of them.
 */
export function ProductsFilters({
   categories,
   brands,
}: Readonly<ProductsFiltersProps>) {
   const router = useRouter()
   const searchParams = useSearchParams()

   /* The input is uncontrolled by the URL while the user types: binding it to
      the query string would push a route on every keystroke. `useEffect` syncs
      it back when the URL changes from the outside (a chip, the back button). */
   const urlQuery = searchParams.get(Q_CONST_URL_QUERY_SEARCH_P) ?? ''
   const [query, setQuery] = React.useState(urlQuery)
   const [filtersOpen, setFiltersOpen] = React.useState(false)
   const lastPushed = React.useRef(urlQuery)
   const pendingParams = React.useRef(searchParams.toString())
   const urlParams = searchParams.toString()
   React.useEffect(() => {
      pendingParams.current = urlParams
   }, [urlParams])

   const category = searchParams.get(CATEGORY) ?? ALL
   const brand = searchParams.get(BRAND) ?? ALL
   const availability = searchParams.get(AVAILABILITY) ?? ALL
   const stock = searchParams.get(STOCK) ?? ALL

   const current = React.useMemo(
      () => ({
         q: urlQuery.trim() || undefined,
         category: category === ALL ? undefined : category,
         brand: brand === ALL ? undefined : brand,
         availability: availability === ALL ? undefined : availability,
         discount:
            searchParams.get(DISCOUNT) === DISCOUNT_ENABLED_QUERY_VALUE
               ? DISCOUNT_ENABLED_QUERY_VALUE
               : undefined,
         stock: stock === ALL ? undefined : stock,
      }),
      [availability, brand, category, searchParams, stock, urlQuery]
   )

   const push = React.useCallback(
      (next: Record<string, string | undefined>) => {
         const params = new URLSearchParams(pendingParams.current)
         params.delete(PAGE)
         for (const [key, value] of Object.entries(next)) {
            if (value) params.set(key, value)
            else params.delete(key)
         }
         pendingParams.current = params.toString()
         const qs = params.toString()
         const formatAdminProductsQs = () => {
            const formatted = `/admin/products?${qs}` as const
            return formatted
         }
         router.push(qs ? formatAdminProductsQs() : ADMIN_PRODUCTS_2)
      },
      [router]
   )

   /* Debounce the search. `lastPushed` keeps the sync effect below from
      resetting the caret, and keeps a second identical push from re-querying. */
   React.useEffect(() => {
      const trimmed = query.trim()
      if (trimmed === lastPushed.current.trim()) return

      const timer = setTimeout(() => {
         lastPushed.current = trimmed
         /* `trimmed` is non-empty here: clearing the box back to '' matches
            `lastPushed` and returns above, so there is no falsy arm. */
         push({ q: trimmed })
      }, SEARCH_DEBOUNCE_MS)

      return () => {
         clearTimeout(timer)
      }
   }, [push, query])

   /* URL changed from outside the input (chip, clear-all, back button). */
   React.useEffect(() => {
      if (urlQuery === lastPushed.current) return
      lastPushed.current = urlQuery
      setQuery(urlQuery)
   }, [urlQuery])

   const chips: ActiveChip[] = []
   if (current.q) {
      const formatCurrentQ = () => {
         const formatted = `«${current.q}»` as const
         return formatted
      }
      chips.push({
         key: Q_CONST_URL_QUERY_SEARCH_P,
         label: formatCurrentQ(),
         next: { q: undefined },
      })
   }
   if (current.category) {
      chips.push({
         key: CATEGORY,
         /* The chip only exists because the param does, and ids come from the
            same list the picker offers — so the lookup cannot miss. */
         label: titleOf(categories, current.category),
         next: { category: undefined },
      })
   }
   if (current.brand) {
      chips.push({
         key: BRAND,
         label: titleOf(brands, current.brand),
         next: { brand: undefined },
      })
   }
   if (current.availability) {
      chips.push({
         key: AVAILABILITY,
         label:
            current.availability === AVAILABLE
               ? productsT(FILTER_AVAILABLE)
               : productsT(FILTER_UNAVAILABLE),
         next: { availability: undefined },
      })
   }
   if (current.stock) {
      chips.push({
         key: STOCK,
         label:
            current.stock === LOW_CURRENT_STOCK_LOW
               ? productsT(FILTER_STOCK_LOW)
               : productsT(FILTER_STOCK_OUT),
         next: { stock: undefined },
      })
   }
   if (current.discount) {
      chips.push({
         key: DISCOUNT,
         label: productsT(FILTER_DISCOUNTED),
         next: { discount: undefined },
      })
   }

   const clearAll = () => {
      lastPushed.current = ''
      setQuery('')
      pendingParams.current = ''
      router.push(ADMIN_PRODUCTS_2)
   }

   return (
      <div className="flex flex-col gap-3">
         <div className="flex flex-wrap items-center gap-2">
            {/* Search — always visible, 320px on desktop, full width on a
                phone, where a 320px field would push the filters button off
                the screen. */}
            <div className="relative w-full sm:w-80">
               <SearchIcon
                  className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
                  aria-hidden
               />
               <Input
                  value={query}
                  onChange={(event) => {
                     setQuery(event.target.value)
                  }}
                  placeholder={productsT(FILTER_SEARCH_PLACEHOLDER)}
                  aria-label={productsT(FILTER_SEARCH_LABEL)}
                  className="h-10 ps-9 pe-9"
               />
               {query ? (
                  <Button
                     type="button"
                     variant="ghost"
                     size="icon-sm"
                     aria-label={productsT(FILTER_CLEAR)}
                     onClick={() => {
                        lastPushed.current = ''
                        setQuery('')
                        push({ q: undefined })
                     }}
                     className="text-muted-foreground hover:text-foreground absolute end-2 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-sm transition-colors hover:bg-transparent"
                  >
                     <XIcon className="size-3.5" aria-hidden />
                  </Button>
               ) : null}
            </div>

            <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
               <PopoverTrigger asChild>
                  <Button variant="outline" className="h-10 gap-2">
                     <SlidersHorizontalIcon className="size-4" aria-hidden />
                     {productsT(FILTERS)}
                     {chips.length > 0 ? (
                        <span className="bg-primary text-primary-foreground grid size-5 place-items-center rounded-full text-xs tabular-nums">
                           {formatter.number(chips.length)}
                        </span>
                     ) : null}
                  </Button>
               </PopoverTrigger>
               <PopoverContent
                  align="start"
                  tone="panel"
                  className="max-h-dialog overflow-y-auto"
               >
                  <div className="flex flex-col gap-4">
                     <FilterRow
                        label={productsT(FILTER_CATEGORY)}
                        value={category}
                        onChange={(value) => {
                           push({
                              category: value === ALL ? undefined : value,
                           })
                        }}
                        options={[
                           { value: ALL, label: productsT(FILTER_ALL) },
                           ...categories.map((option) => ({
                              value: option.id,
                              label: option.title,
                           })),
                        ]}
                     />
                     <FilterRow
                        label={productsT(FILTER_BRAND)}
                        value={brand}
                        onChange={(value) => {
                           push({ brand: value === ALL ? undefined : value })
                        }}
                        options={[
                           { value: ALL, label: productsT(FILTER_ALL) },
                           ...brands.map((option) => ({
                              value: option.id,
                              label: option.title,
                           })),
                        ]}
                     />
                     <FilterRow
                        label={productsT(FILTER_AVAILABILITY)}
                        value={availability}
                        onChange={(value) => {
                           push({
                              availability: value === ALL ? undefined : value,
                           })
                        }}
                        options={[
                           { value: ALL, label: productsT(FILTER_ALL) },
                           {
                              value: AVAILABLE,
                              label: productsT(FILTER_AVAILABLE),
                           },
                           {
                              value: UNAVAILABLE,
                              label: productsT(FILTER_UNAVAILABLE),
                           },
                        ]}
                     />
                     <FilterRow
                        label={productsT(FILTER_STOCK)}
                        value={stock}
                        onChange={(value) => {
                           push({ stock: value === ALL ? undefined : value })
                        }}
                        options={[
                           { value: ALL, label: productsT(FILTER_ALL) },
                           {
                              value: LOW_CURRENT_STOCK_LOW,
                              label: productsT(FILTER_STOCK_LOW),
                           },
                           {
                              value: OUT_VALUE_OUT,
                              label: productsT(FILTER_STOCK_OUT),
                           },
                        ]}
                     />
                     <FilterRow
                        label={productsT(FILTER_DISCOUNT)}
                        value={current.discount ? DISCOUNTED : ALL}
                        onChange={(value) => {
                           push({
                              discount:
                                 value === ALL
                                    ? undefined
                                    : DISCOUNT_ENABLED_QUERY_VALUE,
                           })
                        }}
                        options={[
                           { value: ALL, label: productsT(FILTER_ALL) },
                           {
                              value: DISCOUNTED,
                              label: productsT(FILTER_DISCOUNTED),
                           },
                        ]}
                     />
                  </div>
               </PopoverContent>
            </Popover>

            {chips.length > 0 ? (
               <Button
                  variant="ghost"
                  onClick={clearAll}
                  className="text-muted-foreground h-10"
               >
                  <XIcon className="size-4" aria-hidden />
                  {productsT(FILTER_CLEAR)}
               </Button>
            ) : null}
         </div>

         {/* Chips: one per active filter, each removable on its own. */}
         {chips.length > 0 ? (
            <ul className="flex flex-wrap items-center gap-1.5">
               {chips.map((chip) => {
                  const formatProductsTFilterClearChipLabel = () => {
                     const formatted =
                        `${productsT(FILTER_CLEAR_2)}: ${chip.label}` as const
                     return formatted
                  }
                  return (
                     <li key={chip.key}>
                        <ButtonBase
                           type="button"
                           onClick={() => {
                              push(chip.next)
                           }}
                           aria-label={formatProductsTFilterClearChipLabel()}
                           className="bg-secondary text-secondary-foreground hover:bg-secondary/80 inline-flex h-7 items-center gap-1.5 rounded-sm pe-1.5 ps-2.5 text-xs transition-colors"
                        >
                           {chip.label}
                           <XIcon className="size-3" aria-hidden />
                        </ButtonBase>
                     </li>
                  )
               })}
               <li>
                  <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     onClick={clearAll}
                     className="text-muted-foreground hover:text-foreground inline-flex h-7 cursor-pointer items-center px-1.5 text-xs font-normal whitespace-normal underline-offset-2 transition-colors hover:bg-transparent hover:underline"
                  >
                     {productsT(CLEAR_FILTERS)}
                  </Button>
               </li>
            </ul>
         ) : null}
      </div>
   )
}
