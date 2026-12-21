import locations from '@/data/iran-locations.json'

const PERSIAN_YEH_CODEPOINT = 0x06_CC
const PERSIAN_YEH = String.fromCodePoint(PERSIAN_YEH_CODEPOINT)
const ARABIC_KAF_CODEPOINT = 0x06_43
const ARABIC_KAF = String.fromCodePoint(ARABIC_KAF_CODEPOINT)
const PERSIAN_KAF_CODEPOINT = 0x06_A9
const PERSIAN_KAF = String.fromCodePoint(PERSIAN_KAF_CODEPOINT)

export const provinces = locations.provinces
export const cities = locations.cities
export const geographySource = locations.source
export function normalizeLocation(value: string) {
   return value
      .trim()
      .replaceAll(/[يى]/g, PERSIAN_YEH)
      .replaceAll(ARABIC_KAF, PERSIAN_KAF)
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
