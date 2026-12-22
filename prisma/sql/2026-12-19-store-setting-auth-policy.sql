-- The customer login page reads these StoreSetting fields through
-- /api/auth/policy. They exist in schema.prisma but were never included in
-- prisma/sql/, the schema path applied by the Vercel production build.
-- Adding them with defaults preserves existing settings rows and makes a
-- second deploy a no-op. If the base StoreSetting table is absent, fail the
-- build instead of silently creating an incomplete replacement table.
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "loginEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "signupEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "emailLoginEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "phoneLoginEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "authBlockedMessage" TEXT NOT NULL DEFAULT 'ورود یا ثبت‌نام در حال حاضر غیرفعال است';
