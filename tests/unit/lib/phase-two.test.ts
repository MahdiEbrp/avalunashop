import { addressInputSchema } from '@/lib/address'
import { readAddressSnapshot } from '@/lib/address-snapshot'
import { carrierMappingSchema } from '@/lib/carrier-city-mapping'
import { cities, provinces, resolveLocation } from '@/lib/geography'
import { LiveShippingCarrierProvider } from '@/lib/providers/shipping-carrier'
import { quoteShipping, quoteShippingWithCarrier } from '@/lib/shipping'

const tehran = resolveLocation({ city: 'تهران' })
if (!tehran) throw new Error('TEHRAN_FIXTURE_MISSING')
const base = {
   type: 'FlatRate' as const,
   amount: 100,
   freeAbove: null,
   allowedCities: [],
}
it('keeps statistical identity distinct and cities inside their parent province', () => {
   expect(provinces).toHaveLength(31)
   expect(cities).toHaveLength(1354)
   expect(new Set(cities.map((city) => city.id)).size).toBe(cities.length)
   expect(
      cities.every((city) =>
         provinces.some((province) => province.id === city.provinceId)
      )
   ).toBe(true)
   expect(resolveLocation({ city: 'كرج' })?.city).toBe('کرج')
   expect(resolveLocation({ city: 'UNKNOWN' })).toBeNull()
   expect(resolveLocation({ cityId: tehran.cityId, city: 'شیراز' })).toBeNull()
   expect(
      resolveLocation({ cityId: tehran.cityId, provinceId: 'UNKNOWN' })
   ).toBeNull()
   expect(resolveLocation({ city: 'اردکان' })).toBeNull()
})
it('rejects invalid geography in address writes and derives canonical labels', () => {
   const body = {
      city: 'تهران',
      address: 'خیابان آزادی',
      phone: '09120000000',
      postalCode: '1234567890',
   }
   expect(addressInputSchema.parse(body)).toMatchObject(tehran)
   expect(
      addressInputSchema.safeParse({ ...body, provinceId: 'forged' }).success
   ).toBe(false)
   expect(
      addressInputSchema.safeParse({ ...body, city: 'invented' }).success
   ).toBe(false)
})
it('intersects province and city coverage and rejects unknown cities even in an unrestricted method', () => {
   expect(
      quoteShipping({ ...base, allowedProvinceIds: ['other'] }, 'تهران', 100)
         .available
   ).toBe(false)
   expect(
      quoteShipping({ ...base, allowedCityIds: ['other'] }, 'تهران', 100)
         .available
   ).toBe(false)
   expect(
      quoteShipping(
         {
            ...base,
            allowedCityIds: [tehran.cityId],
            allowedProvinceIds: [tehran.provinceId],
         },
         'تهران',
         100
      ).available
   ).toBe(true)
   expect(quoteShipping(base, 'invented', 100).available).toBe(false)
})
it('reports missing carrier city codes before attempting real pricing', async () => {
   expect(
      await quoteShippingWithCarrier(
         {
            ...base,
            type: 'CarrierCalculated',
            carrier: {
               code: 'Post',
               provider: new LiveShippingCarrierProvider('Post'),
            },
         },
         'تهران',
         100
      )
   ).toMatchObject({ available: false, reason: 'CARRIER_CITY_CODE_MISSING' })
})
it('validates mapping provenance, city ids, duplicate cities and codes', () => {
   const row = {
      cityId: tehran.cityId,
      code: 'test-code',
      source: 'local-test-only',
   }
   const body = { version: 1, carrierCode: 'Post', mappings: [row] }
   expect(carrierMappingSchema.safeParse(body).success).toBe(true)
   for (const mappings of [
      [{ ...row, cityId: 'unknown' }],
      [{ ...row, source: '' }],
      [row, row],
      [row, { ...row, cityId: cities[0].id }],
   ]) {
      expect(
         carrierMappingSchema.safeParse({ ...body, mappings }).success
      ).toBe(false)
   }
})
it('reads only actual historical snapshots, not a mutable fallback address', () => {
   expect(readAddressSnapshot(null)).toBeNull()
   expect(readAddressSnapshot({ city: 'تهران' })).toBeNull()
   const snapshot = {
      ...tehran,
      address: 'خیابان قدیمی',
      phone: '09120000000',
      postalCode: '1234567890',
      country: 'IRI',
      capturedAt: '2026-12-04T00:00:00.000Z',
   }
   expect(readAddressSnapshot(snapshot)?.address).toBe('خیابان قدیمی')
})
it('resolves an id without a label and rejects a missing label without an id', () => {
   expect(resolveLocation({ cityId: tehran.cityId })).toEqual(tehran)
   expect(resolveLocation({})).toBeNull()
})
it('fails closed when an imported geography row has no parent province', async () => {
   vi.resetModules()
   vi.doMock('@/data/iran-locations.json', () => ({
      default: {
         source: {},
         provinces: [],
         cities: [{ id: 'orphan', name: 'orphan', provinceId: 'missing' }],
      },
   }))
   try {
      const { resolveLocation: resolveOrphan } = await import('@/lib/geography')
      expect(resolveOrphan({ cityId: 'orphan' })).toBeNull()
   } finally {
      vi.doUnmock('@/data/iran-locations.json')
      vi.resetModules()
   }
})
it('enforces carrier coverage on both axes, including a valid mapped city', async () => {
   const method = {
      ...base,
      type: 'CarrierCalculated' as const,
      carrier: {
         code: 'Post' as const,
         provider: new LiveShippingCarrierProvider('Post'),
      },
      carrierCityCode: 'test-only-code',
   }
   for (const coverage of [
      { allowedProvinceIds: ['unknown'] },
      { allowedCityIds: ['unknown'] },
   ]) {
      expect(
         await quoteShippingWithCarrier({ ...method, ...coverage }, 'تهران', 1)
      ).toMatchObject({ available: false, reason: 'CITY_NOT_SUPPORTED' })
   }
   expect(
      await quoteShippingWithCarrier(
         {
            ...method,
            allowedProvinceIds: [tehran.provinceId],
            allowedCityIds: [tehran.cityId],
         },
         'تهران',
         1
      )
   ).toMatchObject({ available: false, reason: 'CARRIER_QUOTE_UNAVAILABLE' })
   expect(await quoteShippingWithCarrier(method, 'unknown', 1)).toMatchObject({
      available: false,
      reason: 'CITY_NOT_SUPPORTED',
   })
})
