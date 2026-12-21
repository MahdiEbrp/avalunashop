'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import type { NumericFacet } from '@/lib/product-filters'
import { setNumericBound } from '@/lib/product-filters'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'

const STRING_MIN = 'min' as const
const STRING_CONST_NEXT_SET_NUMERIC_B = 'max' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_products_components_numeric_facets' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

type DraftByKey = Record<string, { min: string; max: string }>

/**
 * Range controls for NUMBER attributes (حافظه, وزن, …).
 *
 * Unlike the chip facets these need typing, so they cannot be plain links: two
 * inputs per attribute and one submit that rewrites `min_<key>` / `max_<key>`.
 * A bound left empty clears that side, which is how a range is reset — there
 * is no separate «حذف» per attribute, the section's clear link handles all of
 * them at once.
 *
 * The bounds are printed above the inputs so a user never types a value the
 * catalogue cannot contain, and the selection is clamped into them server-side.
 */
export function NumericFacets({
   facets,
   labels,
}: Readonly<{
   facets: NumericFacet[]
   labels: { min: string; max: string; apply: string; unitHint: string }
}>) {
   const router = useRouter()
   const pathname = usePathname()
   const searchParams = useSearchParams()
   /* Every facet gets an entry up front, so the lookups below never miss and
      the component needs no fallback branch that no test could ever reach. */
   const [draft, setDraft] = useState<DraftByKey>(() =>
      Object.fromEntries(
         facets.map((facet) => [
            facet.key,
            {
               min:
                  facet.selected.min === undefined
                     ? ''
                     : String(facet.selected.min),
               max:
                  facet.selected.max === undefined
                     ? ''
                     : String(facet.selected.max),
            },
         ])
      )
   )

   if (facets.length === 0) return null

   const applyOne = (facet: NumericFacet) => {
      const value = draft[facet.key]
      const withMin = setNumericBound(
         searchParams.toString(),
         STRING_MIN,
         facet.key,
         value.min
      )
      /* Both bounds are written from the same snapshot, so the second call
         reads the string the first one produced rather than the original. */
      const next = setNumericBound(
         withMin,
         STRING_CONST_NEXT_SET_NUMERIC_B,
         facet.key,
         value.max
      )
      const formatPathnameNextLine79 = () => {
         const formatted = `${pathname}?${next}` as const
         return formatted
      }
      router.replace(next ? formatPathnameNextLine79() : pathname, {
         scroll: false,
      })
   }

   return (
      <div className="flex flex-wrap items-end gap-4">
         {facets.map((facet) => {
            const value = draft[facet.key]
            const formatLine86 = () => {
               const formatted = ` ${facet.unit}` as const
               return formatted
            }
            const unitSuffix = facet.unit ? formatLine86() : ''
            const formatMinLine104 = () => {
               const formatted = `min-${facet.key}` as const
               return formatted
            }
            const formatMinLine108 = () => {
               const formatted = `min-${facet.key}` as const
               return formatted
            }
            const formatBoundsLine113 = () => {
               const formatted = `bounds-${facet.key}` as const
               return formatted
            }
            const formatLabelsMinFacetNameLine114 = () => {
               const formatted = `${labels.min} ${facet.name}` as const
               return formatted
            }
            const formatMaxLine128 = () => {
               const formatted = `max-${facet.key}` as const
               return formatted
            }
            const formatMaxLine132 = () => {
               const formatted = `max-${facet.key}` as const
               return formatted
            }
            const formatBoundsLine137 = () => {
               const formatted = `bounds-${facet.key}` as const
               return formatted
            }
            const formatLabelsMaxFacetNameLine138 = () => {
               const formatted = `${labels.max} ${facet.name}` as const
               return formatted
            }
            const formatBoundsLine150 = () => {
               const formatted = `bounds-${facet.key}` as const
               return formatted
            }
            const formatFacetBoundsMinToLocaleStringPERSIANREGIONLLine153 =
               () => {
                  const formatted =
                     `${facet.bounds.min.toLocaleString(PERSIAN_REGION_LOCALE)} – ` as const
                  return formatted
               }
            return (
               <form
                  key={facet.definitionId}
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                     event.preventDefault()
                     applyOne(facet)
                  }}
               >
                  <div className="flex flex-col gap-1">
                     <span className="text-sm font-medium">
                        {facet.name}
                        {facet.unit ? (
                           <span className="ms-1 text-xs font-normal text-muted-foreground">
                              {runtimeT('textLine89')}
                              {facet.unit}
                              {runtimeT('textLine90')}
                           </span>
                        ) : null}
                     </span>
                     <div className="flex items-center gap-1">
                        <label className="sr-only" htmlFor={formatMinLine104()}>
                           {labels.min}
                        </label>
                        <ControlInput
                           id={formatMinLine108()}
                           inputMode="decimal"
                           dir="ltr"
                           className="h-9 w-24 rounded-md border border-border bg-background px-2 text-sm"
                           placeholder={String(facet.bounds.min)}
                           aria-describedby={formatBoundsLine113()}
                           aria-label={formatLabelsMinFacetNameLine114()}
                           value={value.min}
                           onChange={(event) => {
                              const next = event.target.value
                              setDraft((current) => ({
                                 ...current,
                                 [facet.key]: { ...value, min: next },
                              }))
                           }}
                        />
                        <span
                           aria-hidden="true"
                           className="text-muted-foreground"
                        >
                           {runtimeT('textLine118')}
                        </span>
                        <label className="sr-only" htmlFor={formatMaxLine128()}>
                           {labels.max}
                        </label>
                        <ControlInput
                           id={formatMaxLine132()}
                           inputMode="decimal"
                           dir="ltr"
                           className="h-9 w-24 rounded-md border border-border bg-background px-2 text-sm"
                           placeholder={String(facet.bounds.max)}
                           aria-describedby={formatBoundsLine137()}
                           aria-label={formatLabelsMaxFacetNameLine138()}
                           value={value.max}
                           onChange={(event) => {
                              const next = event.target.value
                              setDraft((current) => ({
                                 ...current,
                                 [facet.key]: { ...value, max: next },
                              }))
                           }}
                        />
                     </div>
                     <span
                        id={formatBoundsLine150()}
                        className="text-xs text-muted-foreground"
                     >
                        {formatFacetBoundsMinToLocaleStringPERSIANREGIONLLine153() +
                           `${facet.bounds.max.toLocaleString(PERSIAN_REGION_LOCALE)}${unitSuffix}`}
                     </span>
                  </div>
                  <ButtonBase
                     type="submit"
                     className={cn(
                        'h-9 rounded-md border border-border bg-background px-3 text-sm',
                        'transition-colors hover:bg-muted'
                     )}
                  >
                     {labels.apply}
                  </ButtonBase>
               </form>
            )
         })}
      </div>
   )
}
