/**
 * The shop's default VAT rate («مالیات بر ارزش افزوده»), as a fraction.
 *
 * One constant because the fallback used to be copied into checkout, the
 * store-settings endpoint and order creation, and the copies drifted from
 * the database default. The live rate is `StoreSetting.taxRate`; this is
 * only what a missing settings row means, and what a fresh database starts
 * with (`prisma/schema.prisma` carries the same value as the column
 * default, and `prisma/sql/2026-12-28-tax-rate-15.sql` moves an existing
 * production row that still sits on the old 9% default).
 */
export const DEFAULT_TAX_RATE = 0.15

/** The rate as the percent shoppers read: 0.15 → 15. */
export function taxRatePercent(rate: number): number {
   return Math.round(rate * 100)
}
