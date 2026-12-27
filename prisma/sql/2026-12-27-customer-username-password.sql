-- Customer username + password sign-in, alongside OTP. Additive and
-- idempotent: the directory re-runs on every deploy while the previous
-- release is still serving, so every column is nullable or defaulted and
-- the unique index tolerates the NULL usernames of existing OTP customers.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "username" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "customerPasswordHash" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User" ("username");
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "usernameLoginEnabled" BOOLEAN NOT NULL DEFAULT true;
