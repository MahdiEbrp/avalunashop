'use client'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select'
import { cities, provinces, resolveLocation } from '@/lib/geography'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

const LOCATION_NAMESPACE = 'locationPicker'

/* Radix forbids an empty-string item, but clearing back to «choose…» is a
   real choice here (it resets the city), so the empty state is a sentinel
   item mapped back to '' on the way out. Province/city ids are `amar-*`,
   so this can never collide with one. The city list is filtered by the
   chosen province first — at most 113 of the 1,354 cities — so a plain
   Radix Select needs no virtualization or search box. */
const EMPTY = '__empty__'

/* The trigger surface (borderless token background) comes from the ui/select
   primitive; only layout (full width, 44px target) is set at this call site. */

/** Explicit province selection disambiguates cities sharing a name. */
export function LocationPicker({
   value,
   onChange,
   disabled,
   cityId,
   provinceId: initialProvinceId,
}: Readonly<{
   value: string
   onChange: (city: string, cityId: string, provinceId: string) => void
   disabled?: boolean
   cityId?: string
   provinceId?: string
}>) {
   const t = useTranslations(LOCATION_NAMESPACE)
   const current = resolveLocation({
      city: value,
      cityId,
      provinceId: initialProvinceId,
   })
   const [provinceId, setProvinceId] = useState(current?.provinceId ?? '')
   return (
      <div className="grid gap-3 sm:grid-cols-2" dir="rtl">
         <label className="grid gap-2">
            {t('province')}
            <Select
               dir="rtl"
               disabled={disabled}
               value={provinceId || EMPTY}
               onValueChange={(value) => {
                  const next = value === EMPTY ? '' : value
                  setProvinceId(next)
                  onChange('', '', next)
               }}
            >
               <SelectTrigger
                  aria-label={t('province')}
                  className="min-h-11 w-full"
               >
                  <SelectValue placeholder={t('chooseProvince')} />
               </SelectTrigger>
               <SelectContent dir="rtl">
                  <SelectItem value={EMPTY}>{t('chooseProvince')}</SelectItem>
                  {provinces.map((province) => (
                     <SelectItem key={province.id} value={province.id}>
                        {province.name}
                     </SelectItem>
                  ))}
               </SelectContent>
            </Select>
         </label>
         <label className="grid gap-2">
            {t('city')}
            <Select
               dir="rtl"
               disabled={disabled || !provinceId}
               value={
                  cities.find(
                     (city) =>
                        city.provinceId === provinceId && city.name === value
                  )?.id ?? EMPTY
               }
               onValueChange={(next) => {
                  const city = cities.find((entry) => entry.id === next)
                  onChange(city?.name ?? '', city?.id ?? '', provinceId)
               }}
            >
               <SelectTrigger
                  aria-label={t('city')}
                  className="min-h-11 w-full"
               >
                  <SelectValue placeholder={t('chooseCity')} />
               </SelectTrigger>
               <SelectContent dir="rtl">
                  <SelectItem value={EMPTY}>{t('chooseCity')}</SelectItem>
                  {cities
                     .filter((city) => city.provinceId === provinceId)
                     .map((city) => (
                        <SelectItem key={city.id} value={city.id}>
                           {city.name}
                        </SelectItem>
                     ))}
               </SelectContent>
            </Select>
         </label>
      </div>
   )
}
