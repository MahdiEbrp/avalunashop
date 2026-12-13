import { redisCredentials } from '@/lib/redis-credentials'

/**
 * One store has two sets of names.
 *
 * Vercel's Upstash integration creates the store under its old product name and
 * injects `KV_REST_API_URL` / `KV_REST_API_TOKEN`; every other document — this
 * repo's `.env.example`, Upstash's own dashboard — says `UPSTASH_REDIS_REST_*`.
 * A deployment that reads only one spelling concludes it has no Redis at all,
 * and that is what happened here: a connected, working store on the project,
 * `session_store_not_shared` on every production boot, and a rate limiter
 * counting each serverless instance separately.
 */
function clearAll(): void {
   delete process.env.UPSTASH_REDIS_REST_URL
   delete process.env.UPSTASH_REDIS_REST_TOKEN
   delete process.env.KV_REST_API_URL
   delete process.env.KV_REST_API_TOKEN
}

describe('redisCredentials', () => {
   afterEach(() => {
      vi.unstubAllEnvs()
      clearAll()
   })

   it('reads the Upstash names', () => {
      clearAll()
      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://upstash.example')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'upstash-token')

      expect(redisCredentials()).toEqual({
         url: 'https://upstash.example',
         token: 'upstash-token',
      })
   })

   it('reads the KV names Vercel actually injects', () => {
      clearAll()
      vi.stubEnv('KV_REST_API_URL', 'https://kv.example')
      vi.stubEnv('KV_REST_API_TOKEN', 'kv-token')

      expect(redisCredentials()).toEqual({
         url: 'https://kv.example',
         token: 'kv-token',
      })
   })

   it('prefers the documented Upstash names when both exist', () => {
      clearAll()
      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://upstash.example')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'upstash-token')
      vi.stubEnv('KV_REST_API_URL', 'https://kv.example')
      vi.stubEnv('KV_REST_API_TOKEN', 'kv-token')

      const credentials = redisCredentials()

      expect(credentials?.url).toBe('https://upstash.example')
      expect(credentials?.token).toBe('upstash-token')
   })

   it('answers undefined when neither pair is complete', () => {
      clearAll()

      expect(redisCredentials()).toBeUndefined()

      /* A URL without a token is not a store. Reporting half a pair would move
         the failure from boot to the first request that needs Redis. */
      vi.stubEnv('KV_REST_API_URL', 'https://kv.example')
      expect(redisCredentials()).toBeUndefined()

      vi.stubEnv('KV_REST_API_URL', '')
      vi.stubEnv('KV_REST_API_TOKEN', ' '.repeat(3))
      expect(redisCredentials()).toBeUndefined()
   })

   it('does not mix one scheme of url with the other scheme of token', () => {
      clearAll()
      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://upstash.example')
      vi.stubEnv('KV_REST_API_TOKEN', 'kv-token')

      /* Two different stores do not authenticate against each other; treating
         this as configured would turn a typo into an authentication error at
         the first request instead of a clear "no Redis" at boot. */
      expect(redisCredentials()).toBeUndefined()
   })
})
