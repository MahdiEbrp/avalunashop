-- Additive checkout request fingerprint. Legacy orders have no reliably
-- reconstructible request body, so their hash stays NULL and a retry with
-- their key receives 409 rather than replaying an unverified operation.
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "requestHash" TEXT;
