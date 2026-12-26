import {
   activeFilterChips,
   hasHiddenFacetValues,
   visibleFacetValues,
} from '@/lib/facet-display'
import { toggleFacetValue } from '@/lib/product-filters'
import type { AttributeFacet } from '@/lib/product-filters'
import { cn } from '@/lib/utils'
import { ChevronDownIcon, ListFilterIcon, XIcon } from 'lucide-react'
import Link from 'next/link'
import type { CSSProperties } from 'react'

const PRODUCTS = '/products' as const
const FACETS = 'facets' as const
const COMMA_SEPARATOR = ',' as const
const TRUE = 'true' as const
const BOOLEAN_2 = 'BOOLEAN' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const

/**
 * Faceted specification filters for the products listing (رنگ, حافظه, …).
 *
 * Server-rendered links — no client JavaScript: tapping a chip re-navigates
 * `/products` with its `attr.<key>` value added or removed and `page` reset.
 * Collapsing is a `?facets=` parameter for the same reason: a shopper on a slow
 * connection taps «بیشتر» and gets the longer list, instead of waiting for a
 * component to hydrate.
 *
 * Translated labels arrive pre-resolved from the page so this stays a
 * synchronous Server Component (the page already awaits `getTranslations`).
 */
export function AttributeFacets({
   facets,
   query,
   baseQuery,
   expandedKeys,
   labels,
}: Readonly<{
   facets: AttributeFacet[]
   query: string
   baseQuery: string
   /** Facets whose «بیشتر» was pressed, from `?facets=color,storage`. */
   expandedKeys: string[]
   labels: {
      title: string
      clear: string
      yes: string
      no: string
      more: string
      less: string
      activeFilters: string
      remove: string
   }
}>) {
   if (facets.length === 0) return null

   const hasActive = facets.some((facet) =>
      facet.values.some((value) => value.active)
   )

   const facetHref = (key: string, value: string) => {
      const next = toggleFacetValue(query, key, value)

      const formatProductsLine70 = () => {
         const formatted = `/products?${next}` as const
         return formatted
      }
      return next ? formatProductsLine70() : PRODUCTS
   }

   /** «بیشتر»/«کمتر»: toggle one key in `?facets=`, keeping the filters. */
   const expandHref = (facetKey: string, expanded: boolean) => {
      const keys = new Set(expandedKeys)

      if (expanded) keys.add(facetKey)
      else keys.delete(facetKey)

      const params = new URLSearchParams(query)

      if (keys.size > 0) params.set(FACETS, [...keys].join(COMMA_SEPARATOR))
      else params.delete(FACETS)

      const next = params.toString()

      const formatProductsLine87 = () => {
         const formatted = `/products?${next}` as const
         return formatted
      }
      return next ? formatProductsLine87() : PRODUCTS
   }

   const chips = activeFilterChips(facets, (key, value) =>
      toggleFacetValue(query, key, value)
   )

   const formatProductsLine100 = () => {
      const formatted = `/products?${baseQuery}` as const
      return formatted
   }
   return (
      <section
         aria-label={labels.title}
         className="mt-5 space-y-3 border-t border-border pt-5"
      >
         <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-bold">
               <ListFilterIcon
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
               />
               {labels.title}
            </h2>
            {hasActive ? (
               <Link
                  href={baseQuery ? formatProductsLine100() : PRODUCTS}
                  className="inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-semibold text-digikala transition-colors hover:bg-digikala-soft"
               >
                  {labels.clear}
               </Link>
            ) : null}
         </div>

         {/* What is in force, each chip removable on its own. Not decoration:
            on a phone the facet list is behind a sheet, so without these the
            shopper cannot see *what* they filtered by without opening it. */}
         {chips.length > 0 ? (
            <ul
               aria-label={labels.activeFilters}
               className="flex flex-wrap items-center gap-1.5"
            >
               {chips.map((chip) => {
                  const formatChipKeyChipValueLine117 = () => {
                     const formatted = `${chip.key}:${chip.value}` as const
                     return formatted
                  }
                  const formatLabelsRemoveChipLabelLine120 = () => {
                     const formatted =
                        `${labels.remove}: ${chip.label}` as const
                     return formatted
                  }
                  return (
                     <li key={formatChipKeyChipValueLine117()}>
                        <Link
                           href={chip.removeHref}
                           aria-label={formatLabelsRemoveChipLabelLine120()}
                           className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-primary py-1 pe-2.5 ps-3.5 text-xs font-medium text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
                        >
                           {chip.label}
                           <XIcon
                              className="h-3.5 w-3.5 opacity-70"
                              aria-hidden="true"
                           />
                        </Link>
                     </li>
                  )
               })}
            </ul>
         ) : null}

         <div className="flex flex-col gap-1">
            {facets.map((facet) => {
               const expanded = expandedKeys.includes(facet.key)
               const values = visibleFacetValues(facet.values, expanded)
               const canExpand = hasHiddenFacetValues(facet.values)

               return (
                  <details
                     key={facet.definitionId}
                     open
                     className="group border-b border-border py-1 last:border-b-0 last:pb-0"
                  >
                     <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-1 text-sm font-semibold transition-colors hover:text-digikala">
                        {facet.name}
                        {/* The collapse arrow, drawn rather than an icon pack:
                           one triangle is not worth a dependency. */}
                        <ChevronDownIcon
                           aria-hidden="true"
                           className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                        />
                     </summary>

                     <div className="mb-2 mt-1 flex flex-wrap items-center gap-1.5">
                        {values.map((value) => {
                           const booleanLabel =
                              value.value === TRUE ? labels.yes : labels.no
                           const label =
                              facet.type === BOOLEAN_2
                                 ? booleanLabel
                                 : value.label

                           return (
                              <Link
                                 key={value.value}
                                 href={facetHref(facet.key, value.value)}
                                 aria-pressed={value.active}
                                 className={cn(
                                    'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors',
                                    value.active
                                       ? 'bg-primary font-semibold text-primary-foreground shadow-card hover:bg-primary/90'
                                       : 'bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground'
                                 )}
                              >
                                 {value.hex ? (
                                    <span
                                       aria-hidden="true"
                                       className="h-3.5 w-3.5 shrink-0 rounded-full bg-(--swatch) ring-1 ring-inset ring-black/10"
                                       style={
                                          {
                                             '--swatch': value.hex,
                                          } as CSSProperties
                                       }
                                    />
                                 ) : null}
                                 <span>{label}</span>
                                 <span
                                    className={cn(
                                       'text-2xs tabular-nums',
                                       value.active
                                          ? 'opacity-80'
                                          : 'text-muted-foreground'
                                    )}
                                 >
                                    {value.count.toLocaleString(
                                       PERSIAN_REGION_LOCALE
                                    )}
                                 </span>
                              </Link>
                           )
                        })}

                        {canExpand ? (
                           <Link
                              href={expandHref(facet.key, !expanded)}
                              className="inline-flex min-h-9 items-center rounded-full px-2.5 text-xs font-semibold text-digikala transition-colors hover:bg-digikala-soft"
                           >
                              {expanded ? labels.less : labels.more}
                           </Link>
                        ) : null}
                     </div>
                  </details>
               )
            })}
         </div>
      </section>
   )
}
