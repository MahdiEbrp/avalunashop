/**
 * Where the shared Redis is, under either of the two names Vercel gives it.
 *
 * Vercel's Upstash integration creates a store whose variables read
 * `KV_REST_API_URL` / `KV_REST_API_TOKEN`, because the product launched as
 * "Vercel KV" and the variable names stuck. Reading only `UPSTASH_*` meant a
 * project with a connected, billed, working Redis concluded it had none: the
 * session store fell back to per-instance memory and logged the
 * `session_store_not_shared` warning on every production boot, while the rate
 * limiter counted each instance separately.
 *
 * The pair is matched within one scheme, never across the two. A URL from
 * `UPSTASH_*` next to a token from `KV_*` is either a typo or two different
 * stores, and returning it as configured would move the failure from a clear
 * "no Redis" at boot to an authentication error on the first request. `UPSTASH_*`
 * is tried first because it is what `.env.example` documents; a deployment that
 * has both is pointing them at the same store anyway.
 *
 * Read through functions rather than constants: a module that cached the answer
 * at import time could not be reconfigured by `vi.stubEnv` in a test, and Next
 * bundles this file into more than one place.
 */

export interface RedisCredentials {
   url: string
   token: string
}

const SCHEMES = [
   { url: 'UPSTASH_REDIS_REST_URL', token: 'UPSTASH_REDIS_REST_TOKEN' },
   { url: 'KV_REST_API_URL', token: 'KV_REST_API_TOKEN' },
] as const

function present(name: string): string | undefined {
   const value = process.env[name]?.trim()

   return value || undefined
}

/**
 * The pair actually configured, or `undefined`.
 *
 * Both halves must come from the same naming scheme: half a pair is not a
 * usable store, and reporting it as one would turn a missing variable into a
 * runtime failure.
 */
export function redisCredentials(): RedisCredentials | undefined {
   for (const scheme of SCHEMES) {
      const url = present(scheme.url)
      const token = present(scheme.token)
      if (url && token) return { url, token }
   }

   return undefined
}
