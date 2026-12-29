-- Home stories (Instagram-style ring on the storefront home page).
--
-- A brand-new table, so this is purely additive: the previous release, still
-- serving while this runs, never reads or writes it. `IF NOT EXISTS` keeps a
-- second deploy a no-op, and the column names/types/defaults match what
-- `db push` from `schema.prisma` would create, so a later `migrate diff`
-- sees no drift. The cuid primary key is generated client-side by Prisma,
-- so `id` carries no database default; `createdAt` defaults to
-- CURRENT_TIMESTAMP and `updatedAt` is stamped by Prisma on every write.

CREATE TABLE IF NOT EXISTS "Story" (
    "id" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "linkUrl" TEXT,
    "linkLabel" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);
