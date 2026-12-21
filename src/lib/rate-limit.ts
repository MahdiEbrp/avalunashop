import { redisCredentials } from '@/lib/redis-credentials'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { Redis } from '@upstash/redis'
import { NextResponse } from 'next/server'

const HTTP_OK_STATUS = 200

const LIMIT_10 = 10
const LIMIT_60000 = 60_000
const LIMIT_24 = 24
const LIMIT_60 = 60
const LOCAL_COUNT_REDIS_CALL_INCR_KEYS_1 =
   'local count = redis.call("INCR", KEYS[1])' as const
const LOCAL_TTL_REDIS_CALL_PTTL_KEYS_1 =
   'local ttl = redis.call("PTTL", KEYS[1])' as const
const IF_COUNT_1_OR_TTL_0_THEN = 'if count == 1 or ttl < 0 then' as const
const REDIS_CALL_PEXPIRE_KEYS_1_TONUMBER_ARGV_1 =
   '  redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[1]))' as const
const TTL_TONUMBER_ARGV_1 = '  ttl = tonumber(ARGV[1])' as const
const END_END = 'end' as const
const RETURN_COUNT_TTL = 'return { count, ttl }' as const
const TRUE = 'true' as const
const A_SHARED_REDIS_IS_REQUIRED_WHEN_REQUIRE_REDIS_RA =
   'A shared Redis is required when REQUIRE_REDIS_RATE_LIMIT=true: set ' as const
const UPSTASH_REDIS_REST_URL_TOKEN_OR_THE_KV_REST_API_ =
   'UPSTASH_REDIS_REST_URL/TOKEN or the KV_REST_API_URL/TOKEN pair ' as const
const VERCEL_INJECTS_WHEN_YOU_CONNECT_AN_UPSTASH_STORE =
   'Vercel injects when you connect an Upstash store.' as const
const RATE_LIMIT_NO_SHARED_REDIS_CONFIGURED_USING_PER_ =
   '[RATE_LIMIT] no shared Redis configured; using per-instance memory' as const
const MILLISECONDS_PER_SECOND = 1000
const FALSE = 'false' as const
const UNKNOWN = 'unknown' as const
const VERCEL_ENABLED_ENV_VALUE = '1' as const
const X_VERCEL_FORWARDED_FOR = 'x-vercel-forwarded-for' as const
const COMMA_SEPARATOR = ',' as const
const CF_CONNECTING_IP = 'cf-connecting-ip' as const
const X_FORWARDED_FOR = 'x-forwarded-for' as const
const X_REAL_IP = 'x-real-ip' as const
const FAIL = 'fail' as const
const TOO_MANY_REQUESTS = 'TOO MANY REQUESTS' as const

/**
 * Fixed-window rate limiter with atomic Redis execution and hardened memory fallback.
 *
 * Production uses Upstash Redis (`UPSTASH_REDIS_REST_URL` and
 * `UPSTASH_REDIS_REST_TOKEN`, or the `KV_REST_API_URL` / `KV_REST_API_TOKEN`
 * names Vercel's Upstash integration injects) with a single atomic Lua script so
 * no counter can
 * ever be created without a TTL. When `REQUIRE_REDIS_RATE_LIMIT=true` is set,
 * missing Redis credentials fail closed instead of falling back to memory.
 */

export interface LimitPolicy {
   /** How many hits are allowed inside one window. */
   limit: number
   /** Window length in milliseconds. */
   windowMs: number
}

export interface LimitVerdict {
   allowed: boolean
   remaining: number
   retryAfterSeconds: number
}

export interface LimitStore {
   /** Counts one hit and reports the hit count and milliseconds left in the window. */
   hit(key: string, windowMs: number): Promise<{ count: number; ttlMs: number }>
   clear(key: string): Promise<void>
}

export const AUTH_SEND_POLICY: LimitPolicy = {
   limit: 6,
   windowMs: LIMIT_10 * LIMIT_60000,
}
export const AUTH_IP_POLICY: LimitPolicy = {
   limit: 20,
   windowMs: LIMIT_10 * LIMIT_60000,
}
export const AUTH_TARGET_DAILY_POLICY: LimitPolicy = {
   limit: 15,
   windowMs: LIMIT_24 * LIMIT_60 * LIMIT_60000,
}
/**
 * How many *new* accounts one address may plant per day.
 *
 * The login form has to persist a code before anyone can verify it, so a row is
 * created on first use — but the per-target daily quota is global, and a caller
 * who exhausted it used to be able to answer for someone else's address. This
 * budget is per IP and only charged when the address is new.
 */
export const OTP_SIGNUP_POLICY: LimitPolicy = {
   limit: 5,
   windowMs: LIMIT_24 * LIMIT_60 * LIMIT_60000,
}
export const SMS_GLOBAL_HOURLY_POLICY: LimitPolicy = {
   limit: 200,
   windowMs: LIMIT_60 * LIMIT_60000,
}
export const AUTH_VERIFY_POLICY: LimitPolicy = {
   limit: 5,
   windowMs: LIMIT_10 * LIMIT_60000,
}
export const AUTH_VERIFY_IP_POLICY: LimitPolicy = {
   limit: 20,
   windowMs: LIMIT_10 * LIMIT_60000,
}
export const CHECKOUT_POLICY: LimitPolicy = { limit: 10, windowMs: 60_000 }
export const ADMIN_WRITE_POLICY: LimitPolicy = { limit: 60, windowMs: 60_000 }
export const USER_WRITE_POLICY: LimitPolicy = { limit: 40, windowMs: 60_000 }
export const SEARCH_SUGGEST_POLICY: LimitPolicy = {
   limit: 60,
   windowMs: 60_000,
}
export const HEALTH_POLICY: LimitPolicy = { limit: 60, windowMs: 60_000 }

const MAX_TRACKED_KEYS = 5000

const ATOMIC_WINDOW_LUA = [
   LOCAL_COUNT_REDIS_CALL_INCR_KEYS_1,
   LOCAL_TTL_REDIS_CALL_PTTL_KEYS_1,
   IF_COUNT_1_OR_TTL_0_THEN,
   REDIS_CALL_PEXPIRE_KEYS_1_TONUMBER_ARGV_1,
   TTL_TONUMBER_ARGV_1,
   END_END,
   RETURN_COUNT_TTL,
].join('\n')

export function createMemoryStore(now: () => number = Date.now): LimitStore {
   const windows = new Map<string, { count: number; resetAt: number }>()

   function purgeExpired(current: number) {
      for (const [entryKey, entry] of windows) {
         if (entry.resetAt <= current) windows.delete(entryKey)
      }
   }

   return {
      hit(key, windowMs) {
         const current = now()
         const existing = windows.get(key)

         if (!existing || existing.resetAt <= current) {
            windows.delete(key)
            windows.set(key, { count: 1, resetAt: current + windowMs })

            if (windows.size > MAX_TRACKED_KEYS) {
               purgeExpired(current)
            }
            if (windows.size > MAX_TRACKED_KEYS) {
               const oldest = windows.keys().next()
               /* v8 ignore next */
               if (!oldest.done) windows.delete(oldest.value)
            }

            return Promise.resolve({ count: 1, ttlMs: windowMs })
         }

         existing.count += 1

         return Promise.resolve({
            count: existing.count,
            ttlMs: existing.resetAt - current,
         })
      },
      clear(key) {
         windows.delete(key)

         return Promise.resolve()
      },
   }
}

export type RedisLike = Pick<Redis, 'eval' | 'del'>

export function createRedisStore(redis: RedisLike): LimitStore {
   return {
      async hit(key, windowMs) {
         const [count, ttl] = await redis.eval<string[], [number, number]>(
            ATOMIC_WINDOW_LUA,
            [key],
            [String(windowMs)]
         )

         return { count, ttlMs: ttl > 0 ? ttl : windowMs }
      },
      async clear(key) {
         await redis.del(key)
      },
   }
}

let activeStore: LimitStore | undefined

export function assertRateLimitConfiguration(): void {
   if (process.env.REQUIRE_REDIS_RATE_LIMIT === TRUE && !redisCredentials()) {
      throw new Error(
         A_SHARED_REDIS_IS_REQUIRED_WHEN_REQUIRE_REDIS_RA +
            UPSTASH_REDIS_REST_URL_TOKEN_OR_THE_KV_REST_API_ +
            VERCEL_INJECTS_WHEN_YOU_CONNECT_AN_UPSTASH_STORE
      )
   }
}

function store(): LimitStore {
   if (activeStore) return activeStore

   assertRateLimitConfiguration()

   const credentials = redisCredentials()

   if (credentials) {
      activeStore = createRedisStore(new Redis(credentials))
   } else {
      console.warn(RATE_LIMIT_NO_SHARED_REDIS_CONFIGURED_USING_PER_)
      activeStore = createMemoryStore()
   }

   return activeStore
}

/** Records one attempt against `key` and reports whether it may proceed. */
export async function consume(
   key: string,
   policy: LimitPolicy
): Promise<LimitVerdict> {
   const { count, ttlMs } = await store().hit(key, policy.windowMs)

   if (count > policy.limit) {
      return {
         allowed: false,
         remaining: 0,
         retryAfterSeconds: Math.max(
            1,
            Math.ceil(ttlMs / MILLISECONDS_PER_SECOND)
         ),
      }
   }

   return {
      allowed: true,
      remaining: policy.limit - count,
      retryAfterSeconds: 0,
   }
}

/** Evaluates ordered rate-limit checks and stops on the first rejection. */
export async function consumeAll(
   checks: readonly { key: string; policy: LimitPolicy }[]
): Promise<LimitVerdict> {
   let minRemaining = Number.POSITIVE_INFINITY

   for (const check of checks) {
      const verdict = await consume(check.key, check.policy)
      if (!verdict.allowed) return verdict
      minRemaining = Math.min(minRemaining, verdict.remaining)
   }

   return {
      allowed: true,
      remaining: Number.isFinite(minRemaining) ? minRemaining : 0,
      retryAfterSeconds: 0,
   }
}

/** Clears a bucket after the protected action succeeded. */
export async function forget(key: string): Promise<void> {
   await store().clear(key)
}

/**
 * Resolves the client IP safely across reverse-proxy topologies:
 * 1. `TRUST_PROXY=false` ignores all proxy headers, including platform ones.
 * 2. Vercel headers require VERCEL=1; Cloudflare requires TRUST_CLOUDFLARE_PROXY=true.
 *    Enable only when ingress overwrites the header and direct access is blocked.
 * 3. `TRUSTED_PROXY_HOPS=n` selects the nth hop from the right of
 *    `x-forwarded-for`, i.e. the address the last trusted proxy saw.
 * 4. Default: the *rightmost* hop, not the leftmost.
 *
 * `x-forwarded-for` is a list that each proxy appends to, and the leftmost entry
 * is whatever the client sent. Behind a plain nginx/Docker proxy an attacker
 * wrote `X-Forwarded-For: 1.2.3.4` and rotated it per request, which gave every
 * request a fresh per-IP rate-limit bucket. The rightmost entry is the one the
 * nearest trusted proxy appended, so it cannot be chosen by the caller.
 */
export function clientIp(req: Request): string {
   // A deployment opt-out overrides every header, including platform headers.
   if (process.env.TRUST_PROXY === FALSE) return UNKNOWN

   // Only trust a platform header when the ingress contract is configured.
   const vercelIp =
      process.env.VERCEL === VERCEL_ENABLED_ENV_VALUE
         ? req.headers.get(X_VERCEL_FORWARDED_FOR)
         : null
   if (vercelIp) {
      /* v8 ignore next */
      return (vercelIp.split(COMMA_SEPARATOR, 1)[0] ?? '').trim()
   }

   const cfIp =
      process.env.TRUST_CLOUDFLARE_PROXY === TRUE
         ? req.headers.get(CF_CONNECTING_IP)?.trim()
         : null
   if (cfIp) return cfIp

   const forwardedFor = req.headers.get(X_FORWARDED_FOR)
   if (forwardedFor) {
      const hops = forwardedFor
         .split(COMMA_SEPARATOR)
         .map((part) => part.trim())
         .filter(Boolean)
      const configuredHops = Number.parseInt(
         process.env.TRUSTED_PROXY_HOPS ?? '',
         10
      )

      if (Number.isInteger(configuredHops) && configuredHops >= 1) {
         const index = Math.max(0, hops.length - configuredHops)
         /* v8 ignore next */
         return hops[index] ?? UNKNOWN
      }

      /* Rightmost: appended by the closest proxy, never written by the client. */
      return hops.at(-1) ?? UNKNOWN
   }

   return req.headers.get(X_REAL_IP)?.trim() || UNKNOWN
}

export function limitKey(
   scope: string,
   ip: string,
   identifier: string
): string {
   const formatRlScopeIpIdentifierSlice_0_200ToLowerCase = () => {
      const formatted =
         `rl:${scope}:${ip}:${identifier.slice(0, HTTP_OK_STATUS).toLowerCase()}` as const
      return formatted
   }
   return formatRlScopeIpIdentifierSlice_0_200ToLowerCase()
}

/** Resets cached store state between isolated unit tests. */
export function resetRateLimitForTests(): void {
   activeStore = undefined
}

/** 429 with the standard retry hint, and never cached. */
export function tooManyRequests(retryAfterSeconds: number): NextResponse {
   return NextResponse.json(
      { status: FAIL, message: TOO_MANY_REQUESTS },
      {
         status: 429,
         headers: {
            'Retry-After': String(retryAfterSeconds),
            'Cache-Control': RESPONSE_CACHE_NO_STORE,
         },
      }
   )
}
