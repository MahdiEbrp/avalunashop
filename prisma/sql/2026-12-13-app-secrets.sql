-- The settings screen's storage: operator-managed settings and secrets in one
-- table, because they differ only in how the value is stored.
--
-- `Setting` rows are plain text and readable from the screen. `Secret` rows are
-- sealed by `src/lib/settings-crypto` with `APP_SETTINGS_ENCRYPTION_KEY`, bound
-- to this table and column, and are write-only from the screen.
--
-- Additive and idempotent, like every file in this directory: the build applies
-- the whole set on every deploy, and a re-run must change nothing.
CREATE TABLE IF NOT EXISTS "AppSetting" (
   "id"             TEXT         NOT NULL,
   "key"            TEXT         NOT NULL,
   "label"          TEXT,
   "group"          TEXT         NOT NULL DEFAULT 'general',
   "kind"           TEXT         NOT NULL DEFAULT 'Setting',
   "value"          TEXT,
   "valueEncrypted" TEXT,
   "valueUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   "isActive"       BOOLEAN      NOT NULL DEFAULT true,
   "isSystem"       BOOLEAN      NOT NULL DEFAULT false,
   "updatedBy"      TEXT,
   "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   "updatedAt"      TIMESTAMP(3) NOT NULL,

   CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AppSetting_key_key" ON "AppSetting" ("key");
CREATE INDEX IF NOT EXISTS "AppSetting_group_idx" ON "AppSetting" ("group");

-- The enum Prisma expects. `DO` blocks are how an idempotent CREATE TYPE works:
-- there is no `IF NOT EXISTS` for a type.
DO $$
BEGIN
   IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AppSettingKind') THEN
      CREATE TYPE "AppSettingKind" AS ENUM ('Setting', 'Secret');
   END IF;
END
$$;

-- Repairs before the constraint, for rows written before it existed. Each
-- one keeps the value the readers actually use and drops only the column
-- they ignore, so a dirty database can still be released:
--
-- * A sealed value under a `Setting` kind is a secret that was mislabelled
--   (production had `smtp-password` and `blob-read-write-token` in exactly
--   this shape, and adding the constraint failed the deploy). The ciphertext
--   only ever comes from the sealing path, so the kind is what is wrong.
-- * A row carrying both columns keeps the one its kind reads and loses the
--   other, which also removes any plaintext copy of a sealed secret.
-- * A row carrying neither is an unset key, which readers already treat the
--   same as a missing row.
--
-- A `Secret` row with only a plaintext value is deliberately not repaired
-- here: SQL cannot seal it, and silently deleting or relabelling a credential
-- is worse than a failed deploy that names the problem.
UPDATE "AppSetting"
   SET "kind" = 'Secret'
 WHERE "kind" = 'Setting'
   AND "value" IS NULL
   AND "valueEncrypted" IS NOT NULL;

UPDATE "AppSetting"
   SET "value" = NULL
 WHERE "kind" = 'Secret'
   AND "value" IS NOT NULL
   AND "valueEncrypted" IS NOT NULL;

UPDATE "AppSetting"
   SET "valueEncrypted" = NULL
 WHERE "kind" = 'Setting'
   AND "value" IS NOT NULL
   AND "valueEncrypted" IS NOT NULL;

DELETE FROM "AppSetting"
 WHERE "value" IS NULL
   AND "valueEncrypted" IS NULL;

-- A `Secret` row must carry a sealed value and a `Setting` row a plain one;
-- enforcing it in the database means a bug in the API cannot store a secret in
-- the readable column.
DO $$
BEGIN
   IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'AppSetting_value_by_kind'
   ) THEN
      ALTER TABLE "AppSetting"
         ADD CONSTRAINT "AppSetting_value_by_kind"
         CHECK (
            ("kind" = 'Secret' AND "valueEncrypted" IS NOT NULL AND "value" IS NULL)
            OR
            ("kind" = 'Setting' AND "value" IS NOT NULL AND "valueEncrypted" IS NULL)
         );
   END IF;
END
$$;

COMMENT ON COLUMN "AppSetting"."valueEncrypted" IS
   'AES-256-GCM ciphertext (v2, purpose-bound). Never returned by any read API.';
COMMENT ON COLUMN "AppSetting"."isSystem" IS
   'Declared in code with a reader behind it: editable, not deletable from the screen.';
