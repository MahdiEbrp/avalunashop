import { reconcilePendingOrders } from '@/lib/payments/reconcile-pending-orders'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'

const AUTHORIZATION_HEADER = 'authorization' as const
const CONTRACT_BEARER = 'Bearer ' as const
const X_CRON_SECRET_HEADER = 'x-cron-secret' as const
const CONTRACT_UTF8 = 'utf8' as const
const MIN_CRON_SECRET_LENGTH = 16
const CODE_CRON_SECRET_NOT_CONFIGURED = 'CRON_SECRET_NOT_CONFIGURED' as const
const CONTRACT_UNAUTHORIZED = 'UNAUTHORIZED' as const
const CODE_INVALID_RECONCILE_OPTIONS = 'INVALID_RECONCILE_OPTIONS' as const
const CONTRACT_RECONCILE_COMPLETED = 'reconcile_completed' as const
const STATUS_WARNING = 'warning' as const
const CONTRACT_INFO = 'info' as const
const CONTRACT_RECONCILE_FAILED = 'reconcile_failed' as const
const STATUS_ERROR = 'error' as const
const CODE_UNKNOWN_ERROR = 'UNKNOWN_ERROR' as const
const CODE_INTERNAL_ERROR = 'INTERNAL_ERROR' as const

function extractCronToken(req: Request): string | null {
   const bearer = req.headers.get(AUTHORIZATION_HEADER)
   if (bearer?.startsWith(CONTRACT_BEARER)) {
      return bearer.slice(CONTRACT_BEARER.length).trim()
   }
   return req.headers.get(X_CRON_SECRET_HEADER)?.trim() ?? null
}

function secretsMatch(expected: string, provided: string): boolean {
   const expectedBuf = Buffer.from(expected, CONTRACT_UTF8)
   const providedBuf = Buffer.from(provided, CONTRACT_UTF8)
   if (expectedBuf.length !== providedBuf.length) return false
   return timingSafeEqual(expectedBuf, providedBuf)
}

export async function POST(req: Request) {
   return reconcile(req)
}

/* Vercel Cron issues GET requests with the same bearer header, so both verbs
   run the same authenticated handler. */
export const GET = POST

async function reconcile(req: Request) {
   const configuredSecret = process.env.CRON_SECRET?.trim() ?? ''
   if (configuredSecret.length < MIN_CRON_SECRET_LENGTH) {
      return NextResponse.json(
         { message: CODE_CRON_SECRET_NOT_CONFIGURED },
         { status: 503, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }

   const providedSecret = extractCronToken(req)
   if (!providedSecret || !secretsMatch(configuredSecret, providedSecret)) {
      return NextResponse.json(
         { message: CONTRACT_UNAUTHORIZED },
         { status: 401, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }

   let body: { expiryMinutes?: number; limit?: number } = {}
   const rawBody = await req.text()
   if (rawBody.trim().length > 0) {
      try {
         const parsed = JSON.parse(rawBody) as
            { expiryMinutes?: number; limit?: number } | unknown[] | null
         if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return NextResponse.json(
               { message: CODE_INVALID_RECONCILE_OPTIONS },
               {
                  status: 400,
                  headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
               }
            )
         }
         body = parsed
      } catch {
         return NextResponse.json(
            { message: CODE_INVALID_RECONCILE_OPTIONS },
            {
               status: 400,
               headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
            }
         )
      }
   }

   const startedAt = Date.now()

   try {
      const result = await reconcilePendingOrders({
         expiryMinutes: body.expiryMinutes,
         limit: body.limit,
      })

      /* One structured line per run, always — not only on failure. An operator
         watching the log can see the sweep is alive, and the run that finds
         stuck orders is the only place those ids are ever surfaced. */
      console.info(
         JSON.stringify({
            event: CONTRACT_RECONCILE_COMPLETED,
            severity:
               result.manualReconciliationOrderIds.length > 0
                  ? STATUS_WARNING
                  : CONTRACT_INFO,
            durationMs: Date.now() - startedAt,
            scannedCount: result.scannedCount,
            skippedForConcurrentRun: result.skippedForConcurrentRun === true,
            releasedCount: result.releasedOrderIds.length,
            /* Orders the sweep proved paid with the provider after the customer
               never returned: they left `PendingPayment` without a callback. */
            completedCount: result.completedOrderIds.length,
            completedOrderIds: result.completedOrderIds,
            manualReconciliationOrderIds: result.manualReconciliationOrderIds,
         })
      )

      return NextResponse.json(result, {
         status: 200,
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      if (
         error instanceof Error &&
         error.message === CODE_INVALID_RECONCILE_OPTIONS
      ) {
         return NextResponse.json(
            { message: CODE_INVALID_RECONCILE_OPTIONS },
            {
               status: 400,
               headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
            }
         )
      }
      /* The scheduled workflow fails on a 5xx, which is what turns this into a
         GitHub Actions notification; the JSON line carries the reason. */
      console.error(
         JSON.stringify({
            event: CONTRACT_RECONCILE_FAILED,
            severity: STATUS_ERROR,
            durationMs: Date.now() - startedAt,
            errorCode:
               error instanceof Error ? error.message : CODE_UNKNOWN_ERROR,
         })
      )
      return NextResponse.json(
         { message: CODE_INTERNAL_ERROR },
         { status: 500, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }
}
