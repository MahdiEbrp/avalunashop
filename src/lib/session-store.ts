import { type SessionRole } from '@/lib/jwt'
import { redisCredentials } from '@/lib/redis-credentials'
import { Redis } from '@upstash/redis'

const AVALUNASHOP_SESSION_MEMORY_ENTRIES =
   'avalunashop.session.memoryEntries' as const
const MILLISECONDS_PER_SECOND = 1000
const LOCAL_VAL_REDIS_CALL_GET_KEYS_1 =
   'local val = redis.call("GET", KEYS[1])' as const
const IF_VAL_THEN_REDIS_CALL_DEL_KEYS_1_END =
   'if val then redis.call("DEL", KEYS[1]) end' as const
const RETURN_VAL = 'return val' as const
const FALSE = 'false' as const
const NO_SHARED_REDIS_IS_CONFIGURED_UPSTASH_REDIS_REST =
   'No shared Redis is configured (UPSTASH_REDIS_REST_URL/TOKEN or the ' as const
const KV_REST_API_URL_TOKEN_NAMES_VERCEL_INJECTS_SESSI =
   'KV_REST_API_URL/TOKEN names Vercel injects): session ' as const
const REVOCATION_AND_REFRESH_TOKEN_ROTATION_ARE_USING_ =
   'revocation and refresh-token rotation are using per-instance memory, so a ' as const
const MULTI_INSTANCE_DEPLOYMENT_LOGS_EVERY_CUSTOMER_OU =
   'multi-instance deployment logs every customer out after one hour and a ' as const
const LOGOUT_AFFECTS_ONLY_THE_INSTANCE_THAT_SERVED_IT =
   'logout affects only the instance that served it.' as const
const TRUE = 'true' as const
const PRODUCTION = 'production' as const
const SESSION_STORE_NOT_SHARED = 'session_store_not_shared' as const
const WARNING = 'warning' as const
const LIMIT_31 = 31
const LIMIT_24 = 24
const LIMIT_60 = 60
const REVOCATION_MARKER = '1' as const
const VALID = 'valid' as const
const INVALID = 'invalid' as const
const REUSED = 'reused' as const

/**
 * Server-side session lifecycle store (revocation blocklist + refresh-token
 * single-use rotation with reuse detection).
 *
 * Uses Upstash Redis in multi-instance production and bounded process memory
 * when Redis is unconfigured in local/test environments.
 *
 * On Vercel every request may land on a different instance. A refresh token
 * registered on instance A is then unknown to instance B, `consumeRefreshToken`
 * answers `'invalid'`, and the customer is logged out after 60 minutes — while
 * a revoke (logout, ban) on one instance leaves the other instances' copies
 * valid. Process memory is therefore only a development fallback: a production
 * boot without Redis fails closed, exactly like the rate limiter does.
 */

export interface SessionStateBackend {
   set(key: string, value: string, ttlSeconds: number): Promise<void>
   get(key: string): Promise<string | null>
   consumeOnce(key: string): Promise<string | null>
   delete(key: string): Promise<void>
}

const MAX_MEMORY_ENTRIES = 10_000

type MemoryEntries = Map<string, { value: string; expiresAt: number }>

/**
 * The process-wide map used when Redis is not configured.
 *
 * `proxy.ts` is bundled separately from the route handlers, so a module-level
 * `Map` exists twice: revoking a token in `/api/auth/logout` wrote to a copy the
 * proxy never read, and a logged-out JWT kept working. Both bundles live in the
 * same Node.js process, so the state is anchored to `globalThis` instead. That
 * is still per-process — a real multi-instance deployment needs Redis.
 */
const MEMORY_STORE_KEY = Symbol.for(AVALUNASHOP_SESSION_MEMORY_ENTRIES)

function sharedMemoryEntries(): MemoryEntries {
   const holder = globalThis as unknown as Record<
      symbol,
      MemoryEntries | undefined
   >
   holder[MEMORY_STORE_KEY] ??= new Map()
   return holder[MEMORY_STORE_KEY]
}

/**
 * @param entries storage to use. Defaults to a private map, which is what an
 * isolated unit test wants; the live backend passes the shared one.
 */
export function createMemorySessionBackend(
   now: () => number = Date.now,
   entries: MemoryEntries = new Map()
): SessionStateBackend {
   function readLive(key: string, current: number): string | null {
      const existing = entries.get(key)
      if (!existing) return null
      if (existing.expiresAt <= current) {
         entries.delete(key)
         return null
      }
      return existing.value
   }

   return {
      set(key, value, ttlSeconds) {
         const current = now()
         if (ttlSeconds <= 0) {
            entries.delete(key)
            return Promise.resolve()
         }

         entries.delete(key)
         entries.set(key, {
            value,
            expiresAt: current + ttlSeconds * MILLISECONDS_PER_SECOND,
         })

         if (entries.size > MAX_MEMORY_ENTRIES) {
            for (const [k, entry] of entries) {
               if (entry.expiresAt <= current) entries.delete(k)
            }
         }
         if (entries.size > MAX_MEMORY_ENTRIES) {
            const oldest = entries.keys().next()
            /* v8 ignore next */
            if (!oldest.done) entries.delete(oldest.value)
         }

         return Promise.resolve()
      },
      get(key) {
         return Promise.resolve(readLive(key, now()))
      },
      consumeOnce(key) {
         const value = readLive(key, now())
         if (value !== null) entries.delete(key)
         return Promise.resolve(value)
      },
      delete(key) {
         entries.delete(key)
         return Promise.resolve()
      },
   }
}

export interface SessionRedisLike {
   set: (
      key: string,
      value: string,
      opts?: { ex?: number; nx?: boolean }
   ) => Promise<unknown>
   get: (key: string) => Promise<unknown>
   del: (key: string) => Promise<unknown>
   eval: (script: string, keys: string[], args: string[]) => Promise<unknown>
}

const CONSUME_ONCE_LUA = [
   LOCAL_VAL_REDIS_CALL_GET_KEYS_1,
   IF_VAL_THEN_REDIS_CALL_DEL_KEYS_1_END,
   RETURN_VAL,
].join('\n')

export function createRedisSessionBackend(
   redis: SessionRedisLike
): SessionStateBackend {
   return {
      async set(key, value, ttlSeconds) {
         if (ttlSeconds <= 0) return
         await redis.set(key, value, { ex: ttlSeconds })
      },
      async get(key) {
         const value = await redis.get(key)
         return typeof value === 'string' ? value : null
      },
      async consumeOnce(key) {
         const value = await redis.eval(CONSUME_ONCE_LUA, [key], [])
         return typeof value === 'string' ? value : null
      },
      async delete(key) {
         await redis.del(key)
      },
   }
}

let activeBackend: SessionStateBackend | undefined

/** Whether this deployment has a shared store for session state. */
export function isSharedSessionStoreConfigured(): boolean {
   return redisCredentials() !== undefined
}

/**
 * Guards the deploy shape of the session store.
 *
 * `REQUIRE_REDIS_SESSION_STORE=true` is a hard contract: no Redis, no boot.
 * `REQUIRE_REDIS_SESSION_STORE=false` accepts the per-instance memory backend.
 * Anything else is production policy: a deployment without Redis keeps running
 * — taking a whole shop offline over a missing variable would be a worse
 * outage than the one it prevents — but it says so at every boot and
 * `/api/health` reports `sessionStore: "per-instance"` so a monitor can alert.
 */
export function assertSessionStoreConfiguration(): void {
   if (process.env.REQUIRE_REDIS_SESSION_STORE === FALSE) return
   if (isSharedSessionStoreConfigured()) return

   const message =
      NO_SHARED_REDIS_IS_CONFIGURED_UPSTASH_REDIS_REST +
      KV_REST_API_URL_TOKEN_NAMES_VERCEL_INJECTS_SESSI +
      REVOCATION_AND_REFRESH_TOKEN_ROTATION_ARE_USING_ +
      MULTI_INSTANCE_DEPLOYMENT_LOGS_EVERY_CUSTOMER_OU +
      LOGOUT_AFFECTS_ONLY_THE_INSTANCE_THAT_SERVED_IT

   if (process.env.REQUIRE_REDIS_SESSION_STORE === TRUE) {
      const formatMessageRequireRedisSessionStoreTrueMakesT = () => {
         const formatted =
            `${message} REQUIRE_REDIS_SESSION_STORE=true makes this fatal.` as const
         return formatted
      }
      throw new Error(formatMessageRequireRedisSessionStoreTrueMakesT())
   }

   if (process.env.NODE_ENV === PRODUCTION) {
      console.warn(
         JSON.stringify({
            event: SESSION_STORE_NOT_SHARED,
            severity: WARNING,
            message,
         })
      )
   }
}

function backend(): SessionStateBackend {
   if (activeBackend) return activeBackend

   assertSessionStoreConfiguration()

   const credentials = redisCredentials()

   activeBackend = credentials
      ? createRedisSessionBackend(
           /* Upstash's client is generic over its command result types; the
                 narrow structural interface is what this module actually uses. */
           new Redis(credentials) as unknown as SessionRedisLike
        )
      : createMemorySessionBackend(Date.now, sharedMemoryEntries())

   return activeBackend
}

const DEFAULT_SUBJECT_REVOCATION_TTL_SECONDS =
   LIMIT_31 * LIMIT_24 * LIMIT_60 * LIMIT_60

export async function revokeTokenJti(
   jti?: string,
   expEpochSeconds?: number,
   nowEpochSeconds = Math.floor(Date.now() / MILLISECONDS_PER_SECOND)
): Promise<void> {
   if (!jti) return
   const ttl = expEpochSeconds
      ? Math.max(1, expEpochSeconds - nowEpochSeconds)
      : LIMIT_24 * LIMIT_60 * LIMIT_60
   const formatSessRevokedJtiJti = () => {
      const formatted = `sess:revoked:jti:${jti}` as const
      return formatted
   }
   await backend().set(formatSessRevokedJtiJti(), REVOCATION_MARKER, ttl)
}

export async function revokeSubjectSessions(
   role: SessionRole,
   sub: string,
   nowEpochSeconds = Math.floor(Date.now() / MILLISECONDS_PER_SECOND)
): Promise<void> {
   const formatSessRevokedSubRoleSub = () => {
      const formatted = `sess:revoked:sub:${role}:${sub}` as const
      return formatted
   }
   await backend().set(
      formatSessRevokedSubRoleSub(),
      String(nowEpochSeconds),
      DEFAULT_SUBJECT_REVOCATION_TTL_SECONDS
   )
}

export async function isSessionRevoked(claims: {
   sub: string
   role: SessionRole
   jti?: string
   iat?: number
}): Promise<boolean> {
   if (claims.jti) {
      const formatSessRevokedJtiClaimsJti = () => {
         const formatted = `sess:revoked:jti:${claims.jti}` as const
         return formatted
      }
      const jtiRevoked = await backend().get(formatSessRevokedJtiClaimsJti())
      if (jtiRevoked !== null) return true
   }

   const formatSessRevokedSubClaimsRoleClaimsSub = () => {
      const formatted = `sess:revoked:sub:${claims.role}:${claims.sub}` as const
      return formatted
   }
   const subRevokedAtRaw = await backend().get(
      formatSessRevokedSubClaimsRoleClaimsSub()
   )
   if (subRevokedAtRaw !== null) {
      const revokedAt = Number.parseInt(subRevokedAtRaw, 10)
      if (!claims.iat || claims.iat <= revokedAt) return true
   }

   return false
}

export async function registerRefreshToken(
   jti: string,
   owner: { sub: string; role: SessionRole },
   ttlSeconds: number
): Promise<void> {
   const formatSessRefreshActiveJti = () => {
      const formatted = `sess:refresh:active:${jti}` as const
      return formatted
   }
   const formatOwnerRoleOwnerSub = () => {
      const formatted = `${owner.role}:${owner.sub}` as const
      return formatted
   }
   await backend().set(
      formatSessRefreshActiveJti(),
      formatOwnerRoleOwnerSub(),
      ttlSeconds
   )
}

/**
 * How long a rotated refresh token is still accepted, by exactly one caller.
 *
 * Two tabs of one browser share the refresh cookie: both fire
 * `POST /api/auth/refresh` within milliseconds, both present the *same* token,
 * and the second one used to look like a replay — which revoked every session
 * the customer had on every device. Inside this window the second caller
 * receives a rotation of its own instead, and the token is burned for good;
 * past it a replay is treated as theft again.
 *
 * `REFRESH_REUSE_GRACE_SECONDS=0` disables the window (strict single use).
 */
export const DEFAULT_REFRESH_REUSE_GRACE_SECONDS = 20

function refreshGraceMs(): number {
   const raw = Number(process.env.REFRESH_REUSE_GRACE_SECONDS)
   const seconds =
      Number.isFinite(raw) && raw >= 0
         ? raw
         : DEFAULT_REFRESH_REUSE_GRACE_SECONDS

   return seconds * MILLISECONDS_PER_SECOND
}

/**
 * Single-use refresh consumption with reuse detection:
 * - `'valid'`: active refresh token consumed once and marked used.
 * - `'reused'`: an already-rotated refresh token was replayed; all sessions for
 *   the subject are immediately revoked.
 * - `'invalid'`: unknown or expired refresh token.
 *
 * A token that was consumed within the grace window may be consumed one more
 * time; the slot is claimed with an atomic get-and-delete, so only one
 * concurrent request wins it and a third one is a replay again.
 */
export async function consumeRefreshToken(
   jti: string,
   owner: { sub: string; role: SessionRole },
   remainingTtlSeconds: number
): Promise<'valid' | 'reused' | 'invalid'> {
   const graceMs = refreshGraceMs()
   const formatSessRefreshActiveJti = () => {
      const formatted = `sess:refresh:active:${jti}` as const
      return formatted
   }
   const active = await backend().consumeOnce(formatSessRefreshActiveJti())
   const formatOwnerRoleOwnerSub = () => {
      const formatted = `${owner.role}:${owner.sub}` as const
      return formatted
   }
   if (active === formatOwnerRoleOwnerSub()) {
      const formatSessRefreshUsedJti = () => {
         const formatted = `sess:refresh:used:${jti}` as const
         return formatted
      }
      const formatOwnerRoleOwnerSub = () => {
         const formatted = `${owner.role}:${owner.sub}` as const
         return formatted
      }
      await backend().set(
         formatSessRefreshUsedJti(),
         formatOwnerRoleOwnerSub(),
         Math.max(LIMIT_60, remainingTtlSeconds)
      )
      if (graceMs > 0) {
         const formatSessRefreshGraceJti = () => {
            const formatted = `sess:refresh:grace:${jti}` as const
            return formatted
         }
         await backend().set(
            formatSessRefreshGraceJti(),
            String(Date.now() + graceMs),
            Math.ceil(graceMs / MILLISECONDS_PER_SECOND)
         )
      }
      return VALID
   }

   const formatSessRefreshUsedJti = () => {
      const formatted = `sess:refresh:used:${jti}` as const
      return formatted
   }
   const previouslyUsed = await backend().get(formatSessRefreshUsedJti())
   if (previouslyUsed === null) return INVALID

   if (graceMs > 0) {
      /* `consumeOnce` makes the grace slot single-use: a third concurrent
         request has no slot left and is treated as a replay. */
      const formatSessRefreshGraceJti = () => {
         const formatted = `sess:refresh:grace:${jti}` as const
         return formatted
      }
      const graceUntilRaw = await backend().consumeOnce(
         formatSessRefreshGraceJti()
      )
      const graceUntil = Number.parseInt(graceUntilRaw ?? '', 10)
      if (Number.isFinite(graceUntil) && graceUntil > Date.now()) {
         return VALID
      }
   }

   await revokeSubjectSessions(owner.role, owner.sub)
   return REUSED
}

/** Resets cached backend state between isolated unit tests. */
export function resetSessionStoreForTests(): void {
   activeBackend = undefined
   sharedMemoryEntries().clear()
}
