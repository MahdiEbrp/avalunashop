-- A blog draft must be saveable before its cover image and excerpt
-- exist; both are publish requirements enforced by the application
-- publish gate, not storage requirements. Dropping NOT NULL is
-- idempotent in PostgreSQL, so re-running on every deploy is safe,
-- and it is compatible with the previous release, which always wrote
-- both columns.
ALTER TABLE "Blog" ALTER COLUMN "image" DROP NOT NULL;
ALTER TABLE "Blog" ALTER COLUMN "description" DROP NOT NULL;
