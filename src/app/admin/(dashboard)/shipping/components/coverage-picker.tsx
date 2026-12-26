'use client'

import { Badge } from '@/components/ui/badge'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import {
   cities,
   normalizeLocation,
   provinces,
   resolveLocation,
} from '@/lib/geography'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { ChevronDown, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'

const FA_LOCALE = 'fa-IR' as const

const citiesByProvince = new Map<string, typeof cities>()
for (const city of cities) {
   const list = citiesByProvince.get(city.provinceId) ?? []
   list.push(city)
   citiesByProvince.set(city.provinceId, list)
}
const provinceById = new Map(provinces.map((entry) => [entry.id, entry]))
const cityById = new Map(cities.map((entry) => [entry.id, entry]))

/**
 * Legacy `allowedCities` stored free-text city names, applied as an extra
 * restriction alongside province/city IDs. A name that resolves to exactly
 * one city becomes that city's ID (same restriction, now visible in the
 * picker); ambiguous or unknown names stay as legacy names so an edit/save
 * never silently drops a stored restriction.
 */
export function splitLegacyAllowedCities(
   names: string[],
   existingCityIds: string[]
): { cityIds: string[]; legacyCities: string[] } {
   const cityIds = [...existingCityIds]
   const legacyCities: string[] = []
   for (const name of names) {
      const resolved = resolveLocation({ city: name })
      if (resolved) {
         if (!cityIds.includes(resolved.cityId)) cityIds.push(resolved.cityId)
      } else if (!legacyCities.includes(name)) {
         legacyCities.push(name)
      }
   }
   return { cityIds, legacyCities }
}

export interface CoverageSelection {
   provinceIds: string[]
   cityIds: string[]
   legacyCities: string[]
}

const toggleIn = (list: string[], id: string) =>
   list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id]

const faCount = (value: number) => value.toLocaleString(FA_LOCALE)

export function CoveragePicker({
   provinceIds,
   cityIds,
   legacyCities,
   onChange,
}: Readonly<
   CoverageSelection & { onChange: (next: CoverageSelection) => void }
>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminShipping)
   const [query, setQuery] = useState('')
   const [expanded, setExpanded] = useState<string[]>([])

   const normalizedQuery = normalizeLocation(query)

   const visible = useMemo(() => {
      if (!normalizedQuery) {
         return provinces.map((province) => ({
            province,
            matchedCities: null as typeof cities | null,
         }))
      }
      return provinces.flatMap((province) => {
         const provinceMatches = normalizeLocation(province.name).includes(
            normalizedQuery
         )
         const matchedCities = (citiesByProvince.get(province.id) ?? []).filter(
            (city) => normalizeLocation(city.name).includes(normalizedQuery)
         )
         if (!provinceMatches && matchedCities.length === 0) return []
         return [
            {
               province,
               matchedCities: provinceMatches ? null : matchedCities,
            },
         ]
      })
   }, [normalizedQuery])

   const emit = (patch: Partial<CoverageSelection>) => {
      onChange({ provinceIds, cityIds, legacyCities, ...patch })
   }

   const toggleProvinceCities = (provinceId: string) => {
      const ids = (citiesByProvince.get(provinceId) ?? []).map(
         (city) => city.id
      )
      const allSelected = ids.every((id) => cityIds.includes(id))
      emit({
         cityIds: allSelected
            ? cityIds.filter((id) => !ids.includes(id))
            : [...cityIds, ...ids.filter((id) => !cityIds.includes(id))],
      })
   }

   const hasSelection =
      provinceIds.length > 0 || cityIds.length > 0 || legacyCities.length > 0

   const chip = (key: string, label: string, remove: () => void) => (
      <Badge key={key} variant="chip" className="gap-1 py-1">
         <span>{label}</span>
         <ButtonBase
            type="button"
            aria-label={t('coverageRemove', { name: label })}
            onClick={remove}
            className="rounded-full focus-visible:ring-2 focus-visible:ring-ring"
         >
            <X className="h-3.5 w-3.5" aria-hidden />
         </ButtonBase>
      </Badge>
   )

   return (
      <fieldset className="grid gap-3 sm:col-span-2">
         <legend className="text-sm font-medium">{t('coverageLabel')}</legend>
         <p className="text-xs text-muted-foreground">{t('coverageHint')}</p>

         {hasSelection ? (
            <div className="flex flex-wrap items-center gap-1.5">
               {provinceIds.map((id) =>
                  chip(
                     `province-${id}`,
                     provinceById.get(id)?.name ?? id,
                     () => {
                        emit({
                           provinceIds: provinceIds.filter(
                              (entry) => entry !== id
                           ),
                        })
                     }
                  )
               )}
               {cityIds.map((id) => {
                  const city = cityById.get(id)
                  const label = city
                     ? `${provinceById.get(city.provinceId)?.name ?? ''} — ${city.name}`
                     : id
                  return chip(`city-${id}`, label, () => {
                     emit({ cityIds: cityIds.filter((entry) => entry !== id) })
                  })
               })}
               {legacyCities.map((name) =>
                  chip(`legacy-${name}`, name, () => {
                     emit({
                        legacyCities: legacyCities.filter(
                           (entry) => entry !== name
                        ),
                     })
                  })
               )}
               <ButtonBase
                  type="button"
                  onClick={() => {
                     onChange({
                        provinceIds: [],
                        cityIds: [],
                        legacyCities: [],
                     })
                  }}
                  className="text-xs text-muted-foreground underline-offset-2 hover:underline"
               >
                  {t('coverageClearAll')}
               </ButtonBase>
            </div>
         ) : (
            <p className="text-sm font-medium">{t('coverageAll')}</p>
         )}

         {(provinceIds.length > 0 || cityIds.length > 0) && (
            <p className="text-xs text-muted-foreground">
               {t('coverageSelectedProvinces', {
                  count: faCount(provinceIds.length),
               })}
               {' · '}
               {t('coverageSelectedCities', { count: faCount(cityIds.length) })}
            </p>
         )}
         {legacyCities.length > 0 && (
            <p className="text-xs text-muted-foreground">
               {t('coverageLegacyCities', { names: legacyCities.join('، ') })}
            </p>
         )}

         <ControlInput
            type="search"
            aria-label={t('coverageSearchLabel')}
            placeholder={t('coverageSearchPlaceholder')}
            value={query}
            onChange={(event) => {
               setQuery(event.target.value)
            }}
            className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
         />

         <div className="max-h-80 overflow-y-auto rounded-lg border">
            {visible.length === 0 && (
               <p className="p-3 text-sm text-muted-foreground">
                  {t('coverageNoResults')}
               </p>
            )}
            {visible.map(({ province, matchedCities }) => {
               const provinceCities = citiesByProvince.get(province.id) ?? []
               const shownCities = matchedCities ?? provinceCities
               const isExpanded =
                  expanded.includes(province.id) || normalizedQuery !== ''
               const selectedInProvince = provinceCities.filter((city) =>
                  cityIds.includes(city.id)
               ).length
               const allCitiesSelected =
                  provinceCities.length > 0 &&
                  selectedInProvince === provinceCities.length
               return (
                  <div key={province.id} className="border-b last:border-b-0">
                     <div className="flex items-center gap-2 px-3 py-2">
                        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                           <ControlInput
                              type="checkbox"
                              checked={provinceIds.includes(province.id)}
                              onChange={() => {
                                 emit({
                                    provinceIds: toggleIn(
                                       provinceIds,
                                       province.id
                                    ),
                                 })
                              }}
                           />
                           <span className="truncate">{province.name}</span>
                           <span className="shrink-0 text-xs text-muted-foreground">
                              {t('coverageProvinceCities', {
                                 count: faCount(provinceCities.length),
                              })}
                              {selectedInProvince > 0 &&
                                 ` · ${faCount(selectedInProvince)}`}
                           </span>
                        </label>
                        <ButtonBase
                           type="button"
                           aria-expanded={isExpanded}
                           aria-label={t(
                              isExpanded
                                 ? 'coverageCollapseProvince'
                                 : 'coverageExpandProvince',
                              { province: province.name }
                           )}
                           onClick={() => {
                              setExpanded(toggleIn(expanded, province.id))
                           }}
                           className="rounded-md p-1 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                           <ChevronDown
                              aria-hidden
                              className={cn(
                                 'h-4 w-4 transition-transform',
                                 isExpanded && 'rotate-180'
                              )}
                           />
                        </ButtonBase>
                     </div>
                     {isExpanded && (
                        <div className="grid gap-1 px-3 pb-3 ps-9">
                           <label className="flex items-center gap-2 text-sm font-medium">
                              <ControlInput
                                 type="checkbox"
                                 checked={allCitiesSelected}
                                 onChange={() => {
                                    toggleProvinceCities(province.id)
                                 }}
                              />
                              <span>
                                 {t(
                                    allCitiesSelected
                                       ? 'coverageClearProvinceCities'
                                       : 'coverageSelectAllCities'
                                 )}
                              </span>
                           </label>
                           <div className="grid gap-1 sm:grid-cols-2">
                              {shownCities.map((city) => (
                                 <label
                                    key={city.id}
                                    className="flex items-center gap-2 text-sm"
                                 >
                                    <ControlInput
                                       type="checkbox"
                                       checked={cityIds.includes(city.id)}
                                       onChange={() => {
                                          emit({
                                             cityIds: toggleIn(
                                                cityIds,
                                                city.id
                                             ),
                                          })
                                       }}
                                    />
                                    <span className="truncate">
                                       {city.name}
                                    </span>
                                 </label>
                              ))}
                           </div>
                        </div>
                     )}
                  </div>
               )
            })}
         </div>
      </fieldset>
   )
}
