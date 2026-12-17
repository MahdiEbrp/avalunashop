import { GET, POST } from '@/app/api/admin/shipping-city-mappings/route'
import { carrierCityCode } from '@/lib/carrier-city-code'

import { ADMIN, bodyOf, get, json, prismaMock, statusOf } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)
const body = {
   version: 1,
   carrierCode: 'Post',
   mappings: [
      {
         cityId: 'amar-c-2301021576',
         code: 'supplied-test-code',
         source: 'local fixture, not real carrier mapping',
      },
   ],
}
it('requires permissions to read and import', async () => {
   expect(await statusOf(GET(get()))).toBe(403)
   expect(await statusOf(POST(json(body)))).toBe(403)
})
it('rejects an invalid carrier and exports only the mapping contract', async () => {
   expect(await statusOf(GET(get(ADMIN)))).toBe(400)
   prismaMock.carrierCityMapping.findMany.mockResolvedValue(body.mappings)
   const response = await GET(
      get(
         ADMIN,
         'http://localhost/api/admin/shipping-city-mappings?carrierCode=Post'
      )
   )
   expect(response.status).toBe(200)
   expect(await response.json()).toEqual(body)
   expect(response.headers.get('cache-control')).toBe('no-store')
})
it('validates malformed JSON, shape and unknown cities before writing', async () => {
   const bad = new Request(
      'http://localhost/api/admin/shipping-city-mappings',
      { method: 'POST', headers: ADMIN, body: '{' }
   )
   expect(await statusOf(POST(bad))).toBe(400)
   const invalid = await POST(
      json(
         { ...body, mappings: [{ ...body.mappings[0], cityId: 'invented' }] },
         ADMIN
      )
   )
   expect(invalid.status).toBe(400)
   expect(prismaMock.carrierCityMapping.upsert).not.toHaveBeenCalled()
})
it('dry-runs by default and rejects codes already owned by another city', async () => {
   expect(await bodyOf(await POST(json(body, ADMIN)))).toEqual({
      dryRun: true,
      count: 1,
   })
   expect(prismaMock.carrierCityMapping.upsert).not.toHaveBeenCalled()
   prismaMock.carrierCityMapping.findMany.mockResolvedValue([
      { cityId: 'other', code: body.mappings[0].code },
   ])
   expect(await statusOf(POST(json(body, ADMIN)))).toBe(409)
})
it('applies an upsert atomically only with explicit apply=true', async () => {
   const request = () =>
      new Request(
         'http://localhost/api/admin/shipping-city-mappings?apply=true',
         {
            method: 'POST',
            headers: { ...ADMIN, 'content-type': 'application/json' },
            body: JSON.stringify(body),
         }
      )
   expect(await bodyOf(await POST(request()))).toEqual({
      dryRun: false,
      count: 1,
   })
   expect(prismaMock.carrierCityMapping.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
         create: { ...body.mappings[0], carrierCode: 'Post' },
      })
   )
   prismaMock.$transaction.mockRejectedValueOnce(new Error('unique conflict'))
   expect(await statusOf(POST(request()))).toBe(409)
})
it('resolves independently supplied carrier codes or returns missing', async () => {
   expect(await carrierCityCode('Post', body.mappings[0].cityId)).toBeNull()
   prismaMock.carrierCityMapping.findUnique.mockResolvedValue({
      code: 'carrier-code',
   })
   expect(await carrierCityCode('Post', body.mappings[0].cityId)).toBe(
      'carrier-code'
   )
})
it.each([true, false])(
   'validates canonical province and city ids in create and patch (valid=%s)',
   async (valid) => {
      const { POST: create } =
         await import('@/app/api/admin/shipping-methods/route')
      const { PATCH: patch } =
         await import('@/app/api/admin/shipping-methods/[methodId]/route')
      const coverage = {
         allowedProvinceIds: [valid ? 'amar-p-23' : 'unknown'],
         allowedCityIds: [valid ? 'amar-c-2301021576' : 'unknown'],
      }
      prismaMock.shippingMethod.findUnique.mockResolvedValue({
         id: 'method',
         type: 'FlatRate',
         freeAbove: null,
      })
      prismaMock.shippingMethod.create.mockResolvedValue({ id: 'new' })
      prismaMock.shippingMethod.update.mockResolvedValue({ id: 'method' })
      const created = await create(
         json(
            {
               code: 'test-rate',
               title: 'آزمایش',
               type: 'FlatRate',
               amount: 1,
               ...coverage,
            },
            ADMIN
         )
      )
      const patched = await patch(json(coverage, ADMIN), {
         params: Promise.resolve({ methodId: 'method' }),
      })
      expect(created.status).toBe(valid ? 201 : 400)
      expect(patched.status).toBe(valid ? 200 : 400)
   }
)
