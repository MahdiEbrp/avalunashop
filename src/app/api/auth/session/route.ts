import {
   getUnifiedSessionIdentity,
   parseCookieHeader,
} from '@/lib/auth-identity'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { isSessionInfrastructureError } from '@/lib/session-errors'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'

const COOKIE = 'cookie' as const
const SESSION_STORE_UNAVAILABLE = 'SESSION_STORE_UNAVAILABLE' as const
const HTTP_SERVICE_UNAVAILABLE = 503

/**
 * Who is signed in, on either door?
 *
 * Public under `/api/auth/**` because the answer for a guest is simply
 * `{ customer: null, admin: null }`, and because the storefront header must
 * recognise an admin-only session that the proxy would otherwise never
 * stamp identity headers for. The handler trusts nothing from the client:
 * both access cookies are verified and the account is re-read in
 * `getUnifiedSessionIdentity`.
 */
export async function GET(req: Request) {
   const cookies = parseCookieHeader(req.headers.get(COOKIE))

   try {
      const identity = await getUnifiedSessionIdentity({
         get: (name) => {
            const value = cookies.get(name)
            return value ? { value } : undefined
         },
      })

      return NextResponse.json(identity, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      if (isSessionInfrastructureError(error)) {
         return getErrorResponse(
            HTTP_SERVICE_UNAVAILABLE,
            SESSION_STORE_UNAVAILABLE
         )
      }
      throw error
   }
}
