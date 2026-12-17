-- MANUAL RELEASE GATE. NOT in prisma/sql: never applied automatically on deploy.
-- Back up and review under docs/release-runbook.md before any non-local use.
-- PostgreSQL 15+ required. Preflight fails on duplicate sibling titles; no rows
-- are renamed, reparented or deleted. Add stronger uniqueness before dropping old.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS "Category_parentId_title_key"
   ON "Category" ("parentId", "title") NULLS NOT DISTINCT;
ALTER TABLE "Category" DROP CONSTRAINT IF EXISTS "Category_title_key";
DROP INDEX IF EXISTS "Category_title_key";
COMMIT;
