import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { observeRouteHandler } from '@/lib/observability/errors'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { terminateSession } from '@/lib/session'
import { NextResponse } from 'next/server'

const ADMIN_ROLE = 'admin' as const
const STATUS_FAIL = 'fail' as const
const CODE_METHOD_NOT_ALLOWED = 'METHOD_NOT_ALLOWED' as const
const HTTP_POST_METHOD = 'POST' as const

/**
 * Ends the admin session via POST and revokes presented session tokens.
 * GET is explicitly rejected with 405 to prevent cross-site logout CSRF.
 */
async function POSTImpl(req: Request) {
   /* A session-store outage here would otherwise 500 with no line of its
      own; `terminateSession` handles its own known failures. */
   return await observeRouteHandler(() => terminateSession(req, ADMIN_ROLE))
}

export function GET() {
   return NextResponse.json(
      { status: STATUS_FAIL, message: CODE_METHOD_NOT_ALLOWED },
      {
         status: 405,
         headers: {
            Allow: HTTP_POST_METHOD,
            'Cache-Control': RESPONSE_CACHE_NO_STORE,
         },
      }
   )
}

export const POST = withBrowserMutationReceipt(POSTImpl)
