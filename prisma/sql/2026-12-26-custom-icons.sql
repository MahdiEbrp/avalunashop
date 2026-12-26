-- Custom SVG icons uploaded through the admin icon browser. Additive and
-- idempotent: applied on every deploy while the previous release (which
-- does not know this table) is still serving traffic.
CREATE TABLE IF NOT EXISTS "CustomIcon" (
   "id" TEXT NOT NULL,
   "name" TEXT NOT NULL,
   "svg" TEXT NOT NULL,
   "viewBox" TEXT NOT NULL DEFAULT '0 0 24 24',
   "bytes" INTEGER NOT NULL,
   "mediaAssetId" TEXT,
   "uploadedBy" TEXT,
   "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   CONSTRAINT "CustomIcon_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CustomIcon_createdAt_idx" ON "CustomIcon" ("createdAt");
