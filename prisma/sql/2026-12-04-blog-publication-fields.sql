-- Blog publication metadata used by the storefront and admin API.
--
-- Additive and idempotent: vercel-build re-applies this directory on every
-- deployment. Existing posts remain published to preserve the old behavior.
ALTER TABLE "Blog"
   ADD COLUMN IF NOT EXISTS "isPublished" BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE "Blog"
   ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);
