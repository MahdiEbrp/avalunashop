-- Contact form inbox: additive and safe to apply repeatedly during Vercel builds.
-- The application schema declares these fields, but Vercel builds intentionally
-- do not run `prisma db push`; this migration keeps the production table aligned.
DO $$
BEGIN
   IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ContactInquiryStatus') THEN
      CREATE TYPE "ContactInquiryStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'CLOSED');
   END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "ContactInquiry" (
   "id"        TEXT                      NOT NULL,
   "name"      VARCHAR(120)              NOT NULL,
   "email"     VARCHAR(254),
   "phone"     VARCHAR(20),
   "subject"   VARCHAR(160)              NOT NULL,
   "message"   TEXT                      NOT NULL,
   "status"    "ContactInquiryStatus"   NOT NULL DEFAULT 'OPEN',
   "createdAt" TIMESTAMP(3)              NOT NULL DEFAULT CURRENT_TIMESTAMP,
   "updatedAt" TIMESTAMP(3)              NOT NULL,

   CONSTRAINT "ContactInquiry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ContactInquiry_status_createdAt_idx"
   ON "ContactInquiry" ("status", "createdAt");
