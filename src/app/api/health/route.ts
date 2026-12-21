import { Prisma } from '@/generated/prisma/client'
import prisma from '@/lib/prisma'
import {
   HEALTH_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { isSharedSessionStoreConfigured } from '@/lib/session-store'
import { NextResponse } from 'next/server'

const HEALTH_PROBE_SQL = Prisma.sql`SELECT 1`
const HEALTH_ROUTE = 'health-route' as const
const PROBE = 'probe' as const
const SUCCESS = 'success' as const
const REACHABLE = 'reachable' as const
const SHARED = 'shared' as const
const PER_INSTANCE = 'per-instance' as const
const HEALTH_2 = '[HEALTH]' as const
const FAIL = 'fail' as const
const UNREACHABLE = 'unreachable' as const

/**
 * Liveness + readiness probe.
 *
 * Public on purpose: an uptime monitor has no session. Rate-limited per client
 * IP so an unauthenticated flood cannot exhaust the PostgreSQL connection pool.
 *
 * `sessionStore: "per-instance"` is the alertable signal described in
 * `lib/session-store`: the app is serving, but logins will not survive a
 * multi-instance deployment. It is reported, not failed, because a shop that
 * answers is more useful than one that does not.
 */
export async function GET(req: Request) {
   const verdict = await consume(
      limitKey(HEALTH_ROUTE, clientIp(req), PROBE),
      HEALTH_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const startedAt = Date.now()

   try {
      await prisma.$queryRaw(HEALTH_PROBE_SQL)

      return NextResponse.json(
         {
            status: SUCCESS,
            database: REACHABLE,
            latencyMs: Date.now() - startedAt,
            sessionStore: isSharedSessionStoreConfigured()
               ? SHARED
               : PER_INSTANCE,
         },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error(HEALTH_2, error)

      return NextResponse.json(
         { status: FAIL, database: UNREACHABLE },
         { status: 503, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }
}
