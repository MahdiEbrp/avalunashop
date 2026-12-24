'use client'
import { SelectField } from '@/components/ui/select-field'
import { cities, provinces, resolveLocation } from '@/lib/geography'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

const LOCATION_NAMESPACE = 'locationPicker'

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
            <SelectField
               className="h-11 rounded-xl border bg-background px-3"
               aria-label={t('province')}
               disabled={disabled}
               value={provinceId}
               onChange={(event) => {
                  setProvinceId(event.target.value)
                  onChange('', '', event.target.value)
               }}
            >
               <option value="">{t('chooseProvince')}</option>
               {provinces.map((province) => (
                  <option key={province.id} value={province.id}>
                     {province.name}
                  </option>
               ))}
            </SelectField>
         </label>
         <label className="grid gap-2">
            {t('city')}
            <SelectField
               className="h-11 rounded-xl border bg-background px-3"
               aria-label={t('city')}
               disabled={disabled || !provinceId}
               value={
                  cities.find(
                     (city) =>
                        city.provinceId === provinceId && city.name === value
                  )?.id ?? ''
               }
               onChange={(event) => {
                  const city = cities.find(
                     (entry) => entry.id === event.target.value
                  )
                  onChange(city?.name ?? '', city?.id ?? '', provinceId)
               }}
            >
               <option value="">{t('chooseCity')}</option>
               {cities
                  .filter((city) => city.provinceId === provinceId)
                  .map((city) => (
                     <option key={city.id} value={city.id}>
                        {city.name}
                     </option>
                  ))}
            </SelectField>
         </label>
      </div>
   )
}
