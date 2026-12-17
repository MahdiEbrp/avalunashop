-- MANUAL RELEASE GATE. NOT in prisma/sql: never applied automatically on deploy.
-- Back up and review under docs/release-runbook.md before any non-local use.
-- PostgreSQL 15+ required. No rows are renamed, reparented or deleted.
-- Build stronger uniqueness BEFORE dropping either old constraint. This also
-- upgrades the ordinary nullable composite index emitted by Prisma db:push.
BEGIN;
CREATE UNIQUE INDEX "Category_sibling_release_guard"
   ON "Category" ("parentId", "title") NULLS NOT DISTINCT;
ALTER TABLE "Category" DROP CONSTRAINT IF EXISTS "Category_parentId_title_key";
DROP INDEX IF EXISTS "Category_parentId_title_key";
ALTER INDEX "Category_sibling_release_guard" RENAME TO "Category_parentId_title_key";
ALTER TABLE "Category" DROP CONSTRAINT IF EXISTS "Category_title_key";
DROP INDEX IF EXISTS "Category_title_key";
COMMIT;
