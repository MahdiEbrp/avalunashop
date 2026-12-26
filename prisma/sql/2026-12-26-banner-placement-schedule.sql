-- Banner placement, scheduling and overlay copy.
--
-- Banners used to be one undifferentiated pool: the home page took the first
-- three as the hero slider and the next four as promo tiles, so where a
-- banner appeared depended on how many others existed. `placement` makes the
-- destination explicit (HERO | PROMO | CATEGORY); existing rows default to
-- HERO, which is where the current banners already render. `startsAt` /
-- `endsAt` bound the display window (NULL = unbounded), and `subtitle` /
-- `ctaLabel` / `altText` carry the overlay copy the storefront now renders.
--
-- Additive and previous-release compatible: the old release never reads or
-- writes these columns. Idempotent: re-runs on every deploy.

ALTER TABLE "Banner" ADD COLUMN IF NOT EXISTS "subtitle" TEXT;
ALTER TABLE "Banner" ADD COLUMN IF NOT EXISTS "ctaLabel" TEXT;
ALTER TABLE "Banner" ADD COLUMN IF NOT EXISTS "altText" TEXT;
ALTER TABLE "Banner" ADD COLUMN IF NOT EXISTS "placement" TEXT NOT NULL DEFAULT 'HERO';
ALTER TABLE "Banner" ADD COLUMN IF NOT EXISTS "startsAt" TIMESTAMP(3);
ALTER TABLE "Banner" ADD COLUMN IF NOT EXISTS "endsAt" TIMESTAMP(3);

-- Repair before constraint: a partial earlier attempt could hold a placement
-- the app does not know, or an inverted window; both would fail the CHECKs.
UPDATE "Banner" SET "placement" = 'HERO'
 WHERE "placement" NOT IN ('HERO', 'PROMO', 'CATEGORY');
UPDATE "Banner" SET "endsAt" = NULL
 WHERE "startsAt" IS NOT NULL AND "endsAt" IS NOT NULL AND "endsAt" <= "startsAt";

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Banner_placement_valid'
    ) THEN
        ALTER TABLE "Banner" ADD CONSTRAINT "Banner_placement_valid"
            CHECK ("placement" IN ('HERO', 'PROMO', 'CATEGORY'));
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Banner_schedule_valid'
    ) THEN
        ALTER TABLE "Banner" ADD CONSTRAINT "Banner_schedule_valid"
            CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "endsAt" > "startsAt");
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Banner_placement_active_sort_idx"
    ON "Banner" ("placement", "isActive", "sortOrder");
