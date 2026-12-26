const DEFAULT_DATABASE_POOL_MAX = 10
const MAX_DATABASE_POOL_MAX = 100
const MIN_DATABASE_POOL_FOR_LOCKED_SWEEP = 2

/**
 * The pending-order reconciliation keeps an interactive transaction open while
 * its database helpers use the shared Prisma client. Reserve a second pool
 * connection so DATABASE_POOL_MAX=1 cannot deadlock that sweep.
 */
export function resolveDatabasePoolMax(value: string | undefined): number {
   const requested = Number.parseInt(value ?? '', 10)

   if (
      !Number.isInteger(requested) ||
      requested < 1 ||
      requested > MAX_DATABASE_POOL_MAX
   ) {
      return DEFAULT_DATABASE_POOL_MAX
   }

   return Math.max(requested, MIN_DATABASE_POOL_FOR_LOCKED_SWEEP)
}
