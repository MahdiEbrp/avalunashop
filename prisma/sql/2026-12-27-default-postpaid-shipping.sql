-- Default پس‌کرایه (freight collect) shipping toggle; additive, idempotent.
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "defaultPostpaidShippingEnabled" BOOLEAN NOT NULL DEFAULT true;
