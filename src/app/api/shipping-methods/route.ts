import { carrierCityCode } from '@/lib/carrier-city-code'
import { resolveLocation } from '@/lib/geography'
import prisma from '@/lib/prisma'
import { resolveShippingCarrierProvider } from '@/lib/providers/shipping-carrier'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import {
   canOfferCarrierRate,
   defaultPostpaidShippingMethod,
   quoteShippingWithCarrier,
} from '@/lib/shipping'
import { NextResponse } from 'next/server'

const CITY_HEADER = 'city' as const
const DEFAULT_STORE_ID = 'default' as const
const SORT_ASCENDING = 'asc' as const
const CITYID_HEADER = 'cityId' as const
const PROVINCEID_HEADER = 'provinceId' as const
const CONTRACT_LIVE = 'Live' as const
const CODE_SHIPPING_METHODS_GET = '[SHIPPING_METHODS_GET]' as const
const CODE_SHIPPING_METHODS_READ_FAILED =
   'SHIPPING_METHODS_READ_FAILED' as const

/**
 * The adapter for one carrier row, or `null` when the row is not usable.
 *
 * Kept here rather than inline in the map so the `mode` and `settings` read
 * happens once per method instead of twice — the conditional spread below would
 * otherwise call it four times for one row.
 */
function carrierProviderFor(
   carrier: {
      code: 'Post' | 'Tipax' | 'Chapar'
      mode: 'Live' | 'Fake'
      settings: unknown
   } | null
) {
   if (!carrier) return null

   return resolveShippingCarrierProvider(
      carrier.code,
      carrier.mode,
      carrier.settings
   )
}

export async function GET(req: Request) {
   try {
      const city = new URL(req.url).searchParams.get(CITY_HEADER)?.trim() ?? ''
      const methods = await prisma.shippingMethod.findMany({
         where: { isActive: true },
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { createdAt: SORT_ASCENDING },
         ],
         include: {
            carrier: {
               select: {
                  id: true,
                  code: true,
                  title: true,
                  isActive: true,
                  mode: true,
                  settings: true,
               },
            },
         },
      })

      /* A carrier method is priced by its adapter, which may be asynchronous.
         `Promise.all` keeps the endpoint answering once rather than making the
         caller guess which methods are cheap. */
      const quotes = await Promise.all(
         methods.map(async (method) => {
            /* Bound to a local first: `method.carrier` appears in both the
               condition and the value, and narrowing does not survive into the
               object literal otherwise. */
            const row = method.carrier
            const provider = carrierProviderFor(row)
            const carrier =
               provider && row ? { code: row.code, provider } : null

            const location = resolveLocation({
               city,
               cityId:
                  new URL(req.url).searchParams.get(CITYID_HEADER) || undefined,
               provinceId:
                  new URL(req.url).searchParams.get(PROVINCEID_HEADER) ||
                  undefined,
            })
            const code =
               row && location && row.mode === CONTRACT_LIVE
                  ? await carrierCityCode(row.code, location.cityId)
                  : null
            return quoteShippingWithCarrier(
               {
                  ...method,
                  carrier,
                  carrierCityCode: code,
                  cityId:
                     new URL(req.url).searchParams.get(CITYID_HEADER) ||
                     undefined,
                  provinceId:
                     new URL(req.url).searchParams.get(PROVINCEID_HEADER) ||
                     undefined,
               },
               city,
               0
            )
         })
      )

      /* No active method defined: the shop default is پس‌کرایه (freight
         collect) unless the admin turned it off. Once any method is defined,
         only the defined methods are offered. */
      if (methods.length === 0) {
         const store = await prisma.storeSetting.findUnique({
            where: { id: DEFAULT_STORE_ID },
            select: { defaultPostpaidShippingEnabled: true },
         })
         if (store?.defaultPostpaidShippingEnabled ?? true) {
            return NextResponse.json([defaultPostpaidShippingMethod()], {
               headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
            })
         }
      }

      const result = methods.map((method, index) => {
         const quote = quotes[index]
         /* Stated explicitly so the checkout can explain *why* a carrier method
            is disabled instead of silently omitting the option. */
         const carrierRateAvailable = canOfferCarrierRate({
            carrierIsActive: method.carrier?.isActive ?? false,
            carrierConfigured: Boolean(method.carrierId),
         })
         return {
            carrierRateAvailable,
            id: method.id,
            code: method.code,
            title: method.title,
            description: method.description,
            type: method.type,
            amount: method.amount,
            freeAbove: method.freeAbove,
            allowedCities: method.allowedCities,
            carrier: method.carrier
               ? {
                    id: method.carrier.id,
                    code: method.carrier.code,
                    title: method.carrier.title,
                    isActive: method.carrier.isActive,
                 }
               : null,
            available: quote.available,
            unavailableReason: quote.reason ?? null,
         }
      })

      return NextResponse.json(result, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error(CODE_SHIPPING_METHODS_GET, error)
      return NextResponse.json(
         { message: CODE_SHIPPING_METHODS_READ_FAILED },
         { status: 500 }
      )
   }
}
