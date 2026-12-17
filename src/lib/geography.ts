import locations from '@/data/iran-locations.json'

export const provinces = locations.provinces
export const cities = locations.cities
export const geographySource = locations.source
export function normalizeLocation(value: string) {
   return value
      .trim()
      .replaceAll(/[يى]/g, 'ی')
      .replaceAll('ك', 'ک')
      .replaceAll(/[\s\u200C]+/g, '')
}
export function resolveLocation(input: {
   city?: string
   cityId?: string
   provinceId?: string
}) {
   const matches = cities.filter(
      (city) =>
         (!input.provinceId || city.provinceId === input.provinceId) &&
         (input.cityId
            ? city.id === input.cityId &&
              (!input.city ||
                 normalizeLocation(city.name) === normalizeLocation(input.city))
            : normalizeLocation(city.name) ===
              normalizeLocation(input.city ?? ''))
   )
   if (matches.length !== 1) return null
   const city = matches[0]
   const province = provinces.find((entry) => entry.id === city.provinceId)
   if (!province) return null
   return {
      city: city.name,
      cityId: city.id,
      provinceId: province.id,
      province: province.name,
   }
}
