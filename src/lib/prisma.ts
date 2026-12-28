import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client'
import { resolveDatabasePoolMax } from './database-pool-size'
import { normalizeDatabaseUrl } from './database-url'

const CONTRACT_PRODUCTION = 'production' as const

/* Sensitive authentication hashes and encrypted gateway credentials are omitted
   globally by default so accidental `include` queries never serialize them.
   Internal modules that genuinely verify an OTP or decrypt a gateway secret
   must opt in explicitly with `select`. */
export const GLOBAL_SENSITIVE_OMIT = {
   /* Every stored credential on the shared account row: both password
      hashes, the reset digest, recovery-code digests and the unsubscribe
      token. Auth flows that verify one select it explicitly. */
   user: {
      otpHash: true,
      emailUnsubscribeToken: true,
      passwordHash: true,
      customerPasswordHash: true,
      passwordResetHash: true,
      recoveryCodeHashes: true,
   },
   /* The administrator password hash is never part of a default read; the
     sign-in route selects it explicitly. */
   owner: { otpHash: true, passwordHash: true, passwordResetHash: true },
   author: { otpHash: true },
   paymentProvider: { credentialsEncrypted: true },
   shippingCarrier: { credentialsEncrypted: true },
} as const

/*
 * Pool sizing is per process, and a serverless platform starts many processes:
 * 25 connections × N instances exhausts a small Postgres long before the shop
 * is busy. The default therefore stays modest and an operator who runs a bigger
 * instance (or a dedicated pooler) can raise it.
 *
 * On Vercel there is no shared pool unless a pooler sits in front of Postgres
 * (`?pgbouncer=true` / Neon's pooled endpoint). Set `DATABASE_POOL_MAX` and keep
 * `DATABASE_URL` pointed at the pooler; `docs/release-runbook.md` covers it.
 */
// Prisma 7 requires a driver adapter instead of a `url` in the schema.
const createPrismaClient = () =>
   new PrismaClient({
      adapter: new PrismaPg({
         connectionString: normalizeDatabaseUrl(process.env.DATABASE_URL),
         max: resolveDatabasePoolMax(process.env.DATABASE_POOL_MAX),
         idleTimeoutMillis: 30_000,
      }),
      omit: GLOBAL_SENSITIVE_OMIT,
   })

// Attached to `global` in development to avoid exhausting the connection pool
// on hot reloads. https://pris.ly/d/help/next-js-best-practices
const globalForPrisma = globalThis as unknown as {
   prisma?: ReturnType<typeof createPrismaClient>
}

const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== CONTRACT_PRODUCTION)
   globalForPrisma.prisma = prisma

export default prisma
