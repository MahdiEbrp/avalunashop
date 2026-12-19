-- REVIEW / TEST FIXTURE ONLY. This file is intentionally outside prisma/sql/
-- and must NOT be applied to a release database. `prisma/schema.prisma` is the
-- source of truth and schema changes are applied via the operator-run `db:push`
-- procedure in docs/release-runbook.md. This equivalent idempotent SQL provides
-- a reviewable contract and is exercised against PGlite by the unit suite.
DO $$
BEGIN
   CREATE TYPE "MediaProvider" AS ENUM ('Blob', 'Cloudinary');
EXCEPTION
   WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS "MediaAsset" (
   "id"         TEXT             NOT NULL,
   "provider"   "MediaProvider" NOT NULL,
   "url"        TEXT             NOT NULL,
   "pathname"   TEXT             NOT NULL,
   "name"       TEXT             NOT NULL,
   "alt"        TEXT,
   "mime"       TEXT             NOT NULL,
   "bytes"      INTEGER          NOT NULL,
   "width"      INTEGER,
   "height"     INTEGER,
   "folder"     TEXT,
   "uploadedBy" TEXT,
   "createdAt"  TIMESTAMP(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP,
   "updatedAt"  TIMESTAMP(3)     NOT NULL,
   "deletedAt"  TIMESTAMP(3),

   CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id"),
   CONSTRAINT "MediaAsset_url_key" UNIQUE ("url")
);

CREATE INDEX IF NOT EXISTS "MediaAsset_deletedAt_createdAt_idx"
   ON "MediaAsset" ("deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "MediaAsset_folder_createdAt_idx"
   ON "MediaAsset" ("folder", "createdAt");
CREATE INDEX IF NOT EXISTS "MediaAsset_provider_idx"
   ON "MediaAsset" ("provider");
