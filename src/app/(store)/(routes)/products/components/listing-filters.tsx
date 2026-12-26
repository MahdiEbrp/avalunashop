import type { AttributeFacet, NumericFacet } from '@/lib/product-filters'
import { RulerIcon } from 'lucide-react'

import { AttributeFacets } from './attribute-facets'
import { NumericFacets } from './numeric-facets'

interface ListingFiltersProps {
   facets: AttributeFacet[]
   numericFacets: NumericFacet[]
   query: string
   baseQuery: string
   expandedKeys: string[]
   impossibleRange: boolean
   labels: {
      facetTitle: string
      clearFacets: string
      yes: string
      no: string
      more: string
      less: string
      activeFilters: string
      remove: string
      rangeTitle: string
      rangeInvalid: string
      rangeMin: string
      rangeMax: string
      rangeApply: string
      rangeUnitHint: string
   }
}

/**
 * Both filter groups — attribute facets and numeric ranges — as one block.
 *
 * Used once inside ResponsiveFilters: a desktop column or a mobile drawer.
 */
export function ListingFilters({
   facets,
   numericFacets,
   query,
   baseQuery,
   expandedKeys,
   impossibleRange,
   labels,
}: Readonly<ListingFiltersProps>) {
   return (
      <>
         <AttributeFacets
            facets={facets}
            query={query}
            baseQuery={baseQuery}
            expandedKeys={expandedKeys}
            labels={{
               title: labels.facetTitle,
               clear: labels.clearFacets,
               yes: labels.yes,
               no: labels.no,
               more: labels.more,
               less: labels.less,
               activeFilters: labels.activeFilters,
               remove: labels.remove,
            }}
         />
         {numericFacets.length > 0 ? (
            <section
               aria-label={labels.rangeTitle}
               className="mt-5 border-t border-border pt-5"
            >
               <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <RulerIcon
                     className="h-4 w-4 text-muted-foreground"
                     aria-hidden="true"
                  />
                  {labels.rangeTitle}
               </h2>
               {impossibleRange ? (
                  <p
                     role="alert"
                     className="mb-3 rounded-xl bg-tone-danger/10 px-3 py-2 text-sm leading-6 text-tone-danger-text"
                  >
                     {labels.rangeInvalid}
                  </p>
               ) : null}
               <NumericFacets
                  facets={numericFacets}
                  labels={{
                     min: labels.rangeMin,
                     max: labels.rangeMax,
                     apply: labels.rangeApply,
                     unitHint: labels.rangeUnitHint,
                  }}
               />
            </section>
         ) : null}
      </>
   )
}
