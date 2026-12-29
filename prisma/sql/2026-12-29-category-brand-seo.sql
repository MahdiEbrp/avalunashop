-- Category + Brand SEO overrides.
--
-- `Product` already carries `seoTitle` / `seoDescription` (see
-- `2026-12-26-product-slug-seo.sql`); categories and brands could only ever
-- show their raw title/description in search results. These four nullable
-- columns store the same overrides for the listing pages. NULL is the
-- supported "fall back to title/description" state, not a gap to backfill.
--
-- Additive and compatible with the previous release, which is still serving
-- while this runs: it never reads or writes the new columns, and every
-- existing row lands with NULLs. `IF NOT EXISTS` keeps a second deploy a
-- no-op, and the column names/types match what `db push` from
-- `schema.prisma` would create, so a later `migrate diff` sees no drift.

ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "seoTitle" TEXT;
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "seoDescription" TEXT;
ALTER TABLE "Brand" ADD COLUMN IF NOT EXISTS "seoTitle" TEXT;
ALTER TABLE "Brand" ADD COLUMN IF NOT EXISTS "seoDescription" TEXT;
