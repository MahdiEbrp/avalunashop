-- Product slug + SEO overrides.
--
-- `Product` had no slug or SEO columns: the canonical URL segment was derived
-- from the title on every request (`src/lib/product-url.ts`), so renaming a
-- product silently moved its URL, and search results could only ever show the
-- raw title/description. These three nullable columns store the segment and
-- the overrides explicitly. They are proper columns, not keys inside the
-- `metadata` JSON bag, because that bag is the legacy spec store the PDP
-- still renders from (see `metadataSpecs` in the product page) and because
-- slug uniqueness needs a real index.
--
-- Additive and compatible with the previous release, which is still serving
-- while this runs: it never reads or writes the new columns, and every
-- existing row lands with NULLs. NULL slug is a supported state, not a gap to
-- backfill here — the storefront falls back to the title-derived slug (the
-- exact URL those products already have), and the next admin save stores a
-- slug. Backfilling in SQL would mean reimplementing the Persian slugifier
-- (Arabic letter variants, ZWNJ, length bound) in PostgreSQL and then
-- de-duplicating titles that slugify identically; the application already
-- does both correctly at write time.
--
-- The repair below runs before the unique index, for the usual reason: a
-- database where a partial earlier attempt (or a hand-run `db push`) already
-- created the column may hold duplicate or empty slugs, and
-- `CREATE UNIQUE INDEX` on those rows throws and takes the deploy with it.
-- Empty strings become NULL (the "no stored slug" state), and among
-- duplicates the OLDEST row keeps the slug — it is the one whose URL was
-- indexed first — while later rows return to NULL and their title fallback
-- until an admin saves them again.

ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "slug" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "seoTitle" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "seoDescription" TEXT;

DO $$
DECLARE
    repaired bigint;
BEGIN
    UPDATE "Product" SET "slug" = NULL WHERE "slug" = '';

    /* Ranking by (createdAt, id) breaks ties deterministically, so the same
       row keeps the slug no matter what order the planner returns. NULLs are
       not ranked: any number of them may coexist under a unique index. */
    WITH ranked AS (
        SELECT
            p."id",
            row_number() OVER (
                PARTITION BY p."slug"
                ORDER BY p."createdAt" ASC, p."id" ASC
            ) AS position
          FROM "Product" p
         WHERE p."slug" IS NOT NULL
    )
    UPDATE "Product" target
       SET "slug" = NULL
      FROM ranked
     WHERE target."id" = ranked."id"
       AND ranked.position > 1;

    GET DIAGNOSTICS repaired = ROW_COUNT;
    IF repaired > 0 THEN
        RAISE NOTICE 'cleared a duplicate slug on % product row(s)', repaired;
    END IF;
END $$;

-- `IF NOT EXISTS` keeps a second deploy a no-op. The name matches what Prisma
-- generates for `slug String? @unique`, so a database created by `db push`
-- from the schema keeps the name the Prisma client expects and a later
-- `migrate diff` sees no drift on this index.
CREATE UNIQUE INDEX IF NOT EXISTS "Product_slug_key"
    ON "Product" ("slug");

COMMENT ON INDEX "Product_slug_key" IS
    'Product canonical slug uniqueness. NULL means "derive from title"; the admin API answers a taken slug with 409 PRODUCT_SLUG_TAKEN.';
