-- Default پرداخت در محل (cash on delivery) payment toggle + the order's
-- payment-method snapshot; additive, idempotent.
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "defaultCodPaymentEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paymentMethodName" TEXT;
