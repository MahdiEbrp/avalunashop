-- Nullable columns preserve existing products. Apply before deploying the new client.
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "videoUrl" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "weightGrams" INTEGER;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "packagedWeightGrams" INTEGER;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "preparationDays" INTEGER;
