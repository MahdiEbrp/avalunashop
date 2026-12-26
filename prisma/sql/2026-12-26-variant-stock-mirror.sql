-- Derived mirror: products with variants keep Product.stock equal to the
-- sum of their available variant stock, so admin list/filters/counts agree
-- with the storefront. Idempotent; safe to re-run on every deploy.
UPDATE "Product" AS p
SET "stock" = COALESCE(
   (
      SELECT SUM(GREATEST(v."stock", 0))
      FROM "ProductVariant" AS v
      WHERE v."productId" = p."id" AND v."isAvailable" = true
   ),
   0
)
WHERE EXISTS (
   SELECT 1 FROM "ProductVariant" AS v WHERE v."productId" = p."id"
);
