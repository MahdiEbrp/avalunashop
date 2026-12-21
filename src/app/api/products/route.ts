import { getProductsJson } from '@/lib/catalog'
import { NextResponse } from 'next/server'

const JSON_CONTENT_TYPE = 'application/json' as const
const PRIVATE_MAX_AGE_0_MUST_REVALIDATE =
   'private, max-age=0, must-revalidate' as const
const PRODUCT_GET_2 = '[PRODUCT_GET]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

/**
 * The storefront catalogue.
 *
 * Served from the tagged cache in `lib/catalog.ts` so the hottest read endpoint
 * does one small cache lookup instead of a join per request. It stays behind the
 * proxy's session check, so the response is `private` and must not be stored by
 * a shared cache.
 */
export async function GET() {
   try {
      const body = await getProductsJson()

      return new NextResponse(body, {
         status: 200,
         headers: {
            'Content-Type': JSON_CONTENT_TYPE,
            'Cache-Control': PRIVATE_MAX_AGE_0_MUST_REVALIDATE,
         },
      })
   } catch (error) {
      console.error(PRODUCT_GET_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}
