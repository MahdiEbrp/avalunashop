-- VAT («مالیات بر ارزش افزوده») becomes 15%.
--
-- The effective rate is StoreSetting.taxRate (checkout and order creation
-- read it; TaxRate rows are the admin list). This runs on every deploy, so
-- it must move the old default without ever clobbering a rate an operator
-- deliberately chose afterwards:
--   * no settings row yet  -> create it at 0.15;
--   * row still on the old 0.09 default -> move it to 0.15;
--   * any other value -> left alone, on this deploy and every later one.
INSERT INTO "StoreSetting" ("id", "taxRate", "updatedAt")
VALUES ('default', 0.15, NOW())
ON CONFLICT ("id") DO UPDATE
SET "taxRate" = 0.15, "updatedAt" = NOW()
WHERE "StoreSetting"."taxRate" = 0.09;

-- Fresh databases also start at 15% from the column default alone.
ALTER TABLE "StoreSetting" ALTER COLUMN "taxRate" SET DEFAULT 0.15;

-- Keep the /admin/tax list telling the same story: rows still on the old
-- default move to 15%, custom rows stay, and an empty list gains the
-- standard rate so the screen is never blank.
UPDATE "TaxRate" SET "rate" = 0.15, "updatedAt" = NOW() WHERE "rate" = 0.09;

INSERT INTO "TaxRate" ("id", "title", "rate", "appliesToShipping", "isActive", "priority", "createdAt", "updatedAt")
SELECT 'default-vat', 'مالیات بر ارزش افزوده', 0.15, true, true, 0, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM "TaxRate");
