-- Shared success-only duplicate detection for same-origin browser API writes.
-- Re-run on every deployment; never remove successful receipts automatically,
-- because a page can remain open longer than an arbitrary TTL.
CREATE TABLE IF NOT EXISTS "BrowserMutationReceipt" (
   "id" TEXT NOT NULL,
   "status" TEXT NOT NULL,
   "result" JSONB,
   "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   CONSTRAINT "BrowserMutationReceipt_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "BrowserMutationReceipt" ADD COLUMN IF NOT EXISTS "result" JSONB;
