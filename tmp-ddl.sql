CREATE TYPE "AppSettingKind" AS ENUM ('Setting', 'Secret');

CREATE TYPE "ProviderMode" AS ENUM ('Live', 'Fake');

CREATE TYPE "ProductStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

CREATE TYPE "AttributeType" AS ENUM ('TEXT', 'NUMBER', 'BOOLEAN', 'SINGLE_SELECT', 'MULTI_SELECT', 'COLOR', 'DATE');

CREATE TYPE "OrderStatusEnum" AS ENUM ('PendingPayment', 'Processing', 'Shipped', 'Delivered', 'ReturnProcessing', 'ReturnCompleted', 'Cancelled', 'RefundProcessing', 'RefundCompleted', 'Denied');

CREATE TYPE "PaymentStatusEnum" AS ENUM ('Processing', 'Paid', 'Failed', 'Denied');

CREATE TYPE "ShippingMethodType" AS ENUM ('FlatRate', 'Free', 'FreeAbove', 'CarrierCalculated');

CREATE TYPE "ShippingCarrierCode" AS ENUM ('Post', 'Tipax', 'Chapar');

CREATE TABLE "User" (
    "id" text NOT NULL,
    "email" text,
    "phone" text,
    "name" text,
    "birthday" text,
    "otpHash" text,
    "otpExpiresAt" timestamp(3),
    "otpAttempts" integer NOT NULL DEFAULT 0,
    "emailUnsubscribeToken" text,
    "referralCode" text,
    "isCustomer" boolean NOT NULL DEFAULT true,
    "isActive" boolean NOT NULL DEFAULT true,
    "isBanned" boolean NOT NULL DEFAULT false,
    "isEmailVerified" boolean NOT NULL DEFAULT false,
    "isPhoneVerified" boolean NOT NULL DEFAULT false,
    "isEmailSubscribed" boolean NOT NULL DEFAULT false,
    "isPhoneSubscribed" boolean NOT NULL DEFAULT false,
    "passwordHash" text,
    "passwordUpdatedAt" timestamp(3),
    "passwordResetHash" text,
    "passwordResetExpiresAt" timestamp(3),
    "recoveryCodeHashes" text[] DEFAULT '{}',
    "recoveryCodesCreatedAt" timestamp(3),
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("email"),
    UNIQUE ("phone"),
    UNIQUE ("emailUnsubscribeToken"),
    UNIQUE ("referralCode"),
    UNIQUE ("passwordResetHash")
);

CREATE TABLE "Cart" (
    "userId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("userId") REFERENCES "User" ("id"),
    PRIMARY KEY ("userId")
);

CREATE TABLE "Owner" (
    "id" text NOT NULL,
    "email" text NOT NULL,
    "phone" text,
    "name" text,
    "avatar" text,
    "otpHash" text,
    "otpExpiresAt" timestamp(3),
    "otpAttempts" integer NOT NULL DEFAULT 0,
    "passwordHash" text,
    "passwordUpdatedAt" timestamp(3),
    "passwordResetHash" text,
    "passwordResetExpiresAt" timestamp(3),
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("email"),
    UNIQUE ("phone"),
    UNIQUE ("passwordResetHash")
);

CREATE TABLE "Role" (
    "id" text NOT NULL,
    "labelKey" text NOT NULL,
    "rank" integer NOT NULL,
    "isSystem" boolean NOT NULL DEFAULT false,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "UserRole" (
    "userId" text NOT NULL,
    "roleId" text NOT NULL,
    "assignedById" text,
    "assignedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE,
    FOREIGN KEY ("roleId") REFERENCES "Role" ("id") ON DELETE RESTRICT,
    PRIMARY KEY ("userId", "roleId")
);

CREATE TABLE "InstallationState" (
    "id" text NOT NULL DEFAULT 'default',
    "completedAt" timestamp(3),
    "version" text,
    "primaryOwnerId" text,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "MailSetting" (
    "id" text NOT NULL DEFAULT 'default',
    "mode" "ProviderMode" NOT NULL DEFAULT 'Live',
    "service" text,
    "host" text,
    "port" integer,
    "secure" boolean NOT NULL DEFAULT true,
    "user" text,
    "passwordEncrypted" text,
    "passwordUpdatedAt" timestamp(3),
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "AppSetting" (
    "id" text NOT NULL,
    "key" text NOT NULL,
    "label" text,
    "group" text NOT NULL DEFAULT 'general',
    "kind" "AppSettingKind" NOT NULL DEFAULT 'Setting',
    "value" text,
    "valueEncrypted" text,
    "valueUpdatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" boolean NOT NULL DEFAULT true,
    "isSystem" boolean NOT NULL DEFAULT false,
    "updatedBy" text,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("key")
);

CREATE TABLE "SmsSetting" (
    "id" text NOT NULL DEFAULT 'default',
    "mode" "ProviderMode" NOT NULL DEFAULT 'Live',
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "CapturedMessage" (
    "id" text NOT NULL,
    "channel" text NOT NULL,
    "recipient" text NOT NULL,
    "subject" text,
    "body" text NOT NULL,
    "template" text,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "Author" (
    "id" text NOT NULL,
    "email" text NOT NULL,
    "phone" text,
    "name" text,
    "avatar" text,
    "otpHash" text,
    "otpExpiresAt" timestamp(3),
    "otpAttempts" integer NOT NULL DEFAULT 0,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("email"),
    UNIQUE ("phone")
);

CREATE TABLE "Brand" (
    "id" text NOT NULL,
    "title" text NOT NULL,
    "description" text,
    "logo" text,
    PRIMARY KEY ("id"),
    UNIQUE ("title")
);

CREATE TABLE "Product" (
    "id" text NOT NULL,
    "title" text NOT NULL,
    "description" text,
    "images" text[] DEFAULT ARRAY[]::text[],
    "keywords" text[] DEFAULT ARRAY[]::text[],
    "metadata" jsonb,
    "price" integer NOT NULL DEFAULT 100,
    "discount" integer NOT NULL DEFAULT 0,
    "stock" integer NOT NULL DEFAULT 0,
    "status" "ProductStatus" NOT NULL DEFAULT 'PUBLISHED',
    "isPhysical" boolean NOT NULL DEFAULT true,
    "isAvailable" boolean NOT NULL DEFAULT false,
    "isFeatured" boolean NOT NULL DEFAULT false,
    "isFastDelivery" boolean NOT NULL DEFAULT false,
    "brandId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("brandId") REFERENCES "Brand" ("id")
);

CREATE TABLE "AttributeGroup" (
    "id" text NOT NULL,
    "name" text NOT NULL,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("name")
);

CREATE TABLE "AttributeDefinition" (
    "id" text NOT NULL,
    "name" text NOT NULL,
    "key" text NOT NULL,
    "type" "AttributeType" NOT NULL,
    "unit" text,
    "isFilterable" boolean NOT NULL DEFAULT false,
    "isRequired" boolean NOT NULL DEFAULT false,
    "isActive" boolean NOT NULL DEFAULT true,
    "showOnProductPage" boolean NOT NULL DEFAULT true,
    "isGlobal" boolean NOT NULL DEFAULT false,
    "groupId" text,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("key"),
    FOREIGN KEY ("groupId") REFERENCES "AttributeGroup" ("id") ON DELETE SET NULL
);

CREATE TABLE "AttributeOption" (
    "id" text NOT NULL,
    "definitionId" text NOT NULL,
    "label" text NOT NULL,
    "value" text NOT NULL,
    "colorCode" text,
    "sortOrder" integer NOT NULL DEFAULT 0,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("definitionId") REFERENCES "AttributeDefinition" ("id") ON DELETE CASCADE,
    UNIQUE ("definitionId", "value")
);

CREATE TABLE "ProductAttributeValue" (
    "id" text NOT NULL,
    "productId" text NOT NULL,
    "definitionId" text NOT NULL,
    "valueText" text,
    "valueNumber" double precision,
    "valueBoolean" boolean,
    "valueDate" timestamp(3),
    "optionId" text,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE,
    FOREIGN KEY ("definitionId") REFERENCES "AttributeDefinition" ("id") ON DELETE CASCADE,
    FOREIGN KEY ("optionId") REFERENCES "AttributeOption" ("id") ON DELETE CASCADE
);

CREATE TABLE "ProductOption" (
    "id" text NOT NULL,
    "productId" text NOT NULL,
    "title" text NOT NULL,
    "sortOrder" integer NOT NULL DEFAULT 0,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE
);

CREATE TABLE "ProductOptionValue" (
    "id" text NOT NULL,
    "optionId" text NOT NULL,
    "value" text NOT NULL,
    "colorCode" text,
    "sortOrder" integer NOT NULL DEFAULT 0,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("optionId") REFERENCES "ProductOption" ("id") ON DELETE CASCADE,
    UNIQUE ("optionId", "value")
);

CREATE TABLE "ProductVariant" (
    "id" text NOT NULL,
    "productId" text NOT NULL,
    "sku" text,
    "price" integer,
    "discount" integer,
    "stock" integer NOT NULL DEFAULT 0,
    "image" text,
    "isAvailable" boolean NOT NULL DEFAULT true,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("sku"),
    FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE
);

CREATE TABLE "VariantOptionValue" (
    "variantId" text NOT NULL,
    "optionValueId" text NOT NULL,
    FOREIGN KEY ("variantId") REFERENCES "ProductVariant" ("id") ON DELETE CASCADE,
    FOREIGN KEY ("optionValueId") REFERENCES "ProductOptionValue" ("id") ON DELETE CASCADE,
    PRIMARY KEY ("variantId", "optionValueId")
);

CREATE TABLE "ProductReview" (
    "id" text NOT NULL,
    "text" text NOT NULL,
    "rating" integer NOT NULL,
    "productId" text NOT NULL,
    "userId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("productId") REFERENCES "Product" ("id"),
    FOREIGN KEY ("userId") REFERENCES "User" ("id")
);

CREATE TABLE "Address" (
    "id" text NOT NULL,
    "country" text NOT NULL DEFAULT 'IRI',
    "address" text NOT NULL,
    "city" text NOT NULL,
    "phone" text NOT NULL,
    "postalCode" text NOT NULL,
    "userId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("userId") REFERENCES "User" ("id")
);

CREATE TABLE "Notification" (
    "id" text NOT NULL,
    "content" text NOT NULL,
    "isRead" boolean NOT NULL DEFAULT false,
    "userId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("userId") REFERENCES "User" ("id")
);

CREATE TABLE "DiscountCode" (
    "id" text NOT NULL,
    "code" text NOT NULL,
    "stock" integer NOT NULL DEFAULT 1,
    "description" text,
    "percent" integer NOT NULL,
    "maxDiscountAmount" integer NOT NULL DEFAULT 1,
    "minOrderAmount" integer NOT NULL DEFAULT 0,
    "maxUsesPerUser" integer NOT NULL DEFAULT 1,
    "startDate" timestamp(3) NOT NULL,
    "endDate" timestamp(3) NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("code")
);

CREATE TABLE "PaymentProvider" (
    "id" text NOT NULL,
    "title" text NOT NULL,
    "code" text,
    "mode" "ProviderMode" NOT NULL DEFAULT 'Live',
    "description" text,
    "websiteUrl" text,
    "isActive" boolean NOT NULL DEFAULT false,
    "settings" jsonb,
    "credentialsEncrypted" text,
    "credentialsUpdatedAt" timestamp(3),
    PRIMARY KEY ("id"),
    UNIQUE ("title"),
    UNIQUE ("code")
);

CREATE TABLE "StoreSetting" (
    "id" text NOT NULL DEFAULT 'default',
    "taxEnabled" boolean NOT NULL DEFAULT true,
    "taxRate" double precision NOT NULL DEFAULT 0.09,
    "taxLabel" text NOT NULL DEFAULT 'مالیات بر ارزش افزوده',
    "currency" text NOT NULL DEFAULT 'IRT',
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "ShippingCarrier" (
    "id" text NOT NULL,
    "code" "ShippingCarrierCode" NOT NULL,
    "title" text NOT NULL,
    "isActive" boolean NOT NULL DEFAULT false,
    "mode" "ProviderMode" NOT NULL DEFAULT 'Live',
    "settings" jsonb,
    "credentialsEncrypted" text,
    "credentialsUpdatedAt" timestamp(3),
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("code")
);

CREATE TABLE "TaxRate" (
    "id" text NOT NULL,
    "title" text NOT NULL,
    "rate" double precision NOT NULL,
    "appliesToShipping" boolean NOT NULL DEFAULT true,
    "isActive" boolean NOT NULL DEFAULT true,
    "priority" integer NOT NULL DEFAULT 0,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "Error" (
    "id" text NOT NULL,
    "error" text NOT NULL,
    "userId" text,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("userId") REFERENCES "User" ("id")
);

CREATE TABLE "File" (
    "id" text NOT NULL,
    "url" text NOT NULL,
    "userId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("userId") REFERENCES "User" ("id")
);

CREATE TABLE "Blog" (
    "slug" text NOT NULL,
    "title" text NOT NULL,
    "image" text NOT NULL,
    "description" text NOT NULL,
    "content" text,
    "categories" text[] DEFAULT ARRAY[]::text[],
    "keywords" text[] DEFAULT ARRAY[]::text[],
    "authorId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("slug"),
    FOREIGN KEY ("authorId") REFERENCES "Author" ("id")
);

CREATE TABLE "Banner" (
    "id" text NOT NULL,
    "label" text NOT NULL,
    "image" text NOT NULL,
    "mobileImage" text,
    "linkUrl" text,
    "isActive" boolean NOT NULL DEFAULT true,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "AuditLog" (
    "id" text NOT NULL,
    "actorId" text NOT NULL,
    "actorRole" text NOT NULL,
    "action" text NOT NULL,
    "entityType" text NOT NULL,
    "entityId" text NOT NULL,
    "changes" jsonb,
    "metadata" jsonb,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id")
);

CREATE TABLE "CartItem" (
    "id" text NOT NULL,
    "cartId" text NOT NULL,
    "productId" text NOT NULL,
    "variantId" text,
    "count" integer NOT NULL,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("cartId") REFERENCES "Cart" ("userId"),
    FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE,
    FOREIGN KEY ("variantId") REFERENCES "ProductVariant" ("id") ON DELETE SET NULL
);

CREATE TABLE "ShippingMethod" (
    "id" text NOT NULL,
    "code" text NOT NULL,
    "title" text NOT NULL,
    "description" text,
    "type" "ShippingMethodType" NOT NULL DEFAULT 'FlatRate',
    "amount" integer NOT NULL DEFAULT 0,
    "freeAbove" integer,
    "isActive" boolean NOT NULL DEFAULT true,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "allowedCities" text[] DEFAULT '{}',
    "carrierId" text,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("code"),
    FOREIGN KEY ("carrierId") REFERENCES "ShippingCarrier" ("id") ON DELETE SET NULL
);

CREATE TABLE "Order" (
    "id" text NOT NULL,
    "idempotencyKey" text,
    "number" integer NOT NULL GENERATED BY DEFAULT AS IDENTITY,
    "status" "OrderStatusEnum" NOT NULL,
    "total" integer NOT NULL DEFAULT 100,
    "shipping" integer NOT NULL DEFAULT 100,
    "payable" integer NOT NULL DEFAULT 100,
    "tax" integer NOT NULL DEFAULT 100,
    "discount" integer NOT NULL DEFAULT 0,
    "isPaid" boolean NOT NULL DEFAULT false,
    "isCompleted" boolean NOT NULL DEFAULT false,
    "shippingMethodId" text,
    "shippingCarrierId" text,
    "shippingMethodName" text,
    "shippingCarrierName" text,
    "shippingTrackingNumber" text,
    "taxRateSnapshot" double precision,
    "discountCodeId" text,
    "addressId" text,
    "userId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("number"),
    FOREIGN KEY ("shippingMethodId") REFERENCES "ShippingMethod" ("id") ON DELETE SET NULL,
    FOREIGN KEY ("shippingCarrierId") REFERENCES "ShippingCarrier" ("id") ON DELETE SET NULL,
    FOREIGN KEY ("discountCodeId") REFERENCES "DiscountCode" ("id"),
    FOREIGN KEY ("addressId") REFERENCES "Address" ("id"),
    FOREIGN KEY ("userId") REFERENCES "User" ("id"),
    UNIQUE ("userId", "idempotencyKey")
);

CREATE TABLE "OrderItem" (
    "id" text NOT NULL,
    "orderId" text NOT NULL,
    "productId" text NOT NULL,
    "count" integer NOT NULL,
    "price" integer NOT NULL,
    "discount" integer NOT NULL,
    "variantId" text,
    "variantTitle" text,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("orderId") REFERENCES "Order" ("id"),
    FOREIGN KEY ("productId") REFERENCES "Product" ("id")
);

CREATE TABLE "Refund" (
    "id" text NOT NULL,
    "amount" integer NOT NULL,
    "reason" text NOT NULL,
    "previousStatus" "OrderStatusEnum",
    "orderId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    FOREIGN KEY ("orderId") REFERENCES "Order" ("id"),
    UNIQUE ("orderId")
);

CREATE TABLE "Payment" (
    "id" text NOT NULL,
    "number" integer NOT NULL GENERATED BY DEFAULT AS IDENTITY,
    "status" "PaymentStatusEnum" NOT NULL,
    "refId" text NOT NULL,
    "paymentUrl" text,
    "cardPan" text,
    "cardHash" text,
    "fee" integer,
    "isSuccessful" boolean NOT NULL DEFAULT false,
    "payable" integer NOT NULL,
    "providerId" text NOT NULL,
    "userId" text NOT NULL,
    "orderId" text NOT NULL,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("number"),
    UNIQUE ("refId"),
    FOREIGN KEY ("providerId") REFERENCES "PaymentProvider" ("id"),
    FOREIGN KEY ("userId") REFERENCES "User" ("id"),
    FOREIGN KEY ("orderId") REFERENCES "Order" ("id")
);

CREATE TABLE "CategoryAttribute" (
    "categoryId" text NOT NULL,
    "attributeId" text NOT NULL,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "isRequired" boolean NOT NULL DEFAULT false,
    FOREIGN KEY ("attributeId") REFERENCES "AttributeDefinition" ("id") ON DELETE CASCADE,
    PRIMARY KEY ("categoryId", "attributeId")
);

CREATE TABLE "Category" (
    "id" text NOT NULL,
    "title" text NOT NULL,
    "description" text,
    "image" text,
    "parentId" text,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("id"),
    UNIQUE ("title")
);

ALTER TABLE "CategoryAttribute" ADD CONSTRAINT "CategoryAttribute_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category" ("id") ON DELETE CASCADE;

ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category" ("id") ON DELETE SET NULL;

CREATE TABLE "_CategoryToProduct" ("A" text NOT NULL, "B" text NOT NULL, UNIQUE ("A", "B"), FOREIGN KEY ("A") REFERENCES "Category" ("id") ON DELETE CASCADE ON UPDATE CASCADE, FOREIGN KEY ("B") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE);

CREATE INDEX "_CategoryToProduct_B_index" ON "_CategoryToProduct" ("B");

CREATE TABLE "_BannerToCategory" ("A" text NOT NULL, "B" text NOT NULL, UNIQUE ("A", "B"), FOREIGN KEY ("A") REFERENCES "Banner" ("id") ON DELETE CASCADE ON UPDATE CASCADE, FOREIGN KEY ("B") REFERENCES "Category" ("id") ON DELETE CASCADE ON UPDATE CASCADE);

CREATE INDEX "_BannerToCategory_B_index" ON "_BannerToCategory" ("B");

CREATE INDEX "UserRole_idx_0" ON "UserRole" ("roleId");

CREATE INDEX "AppSetting_idx_0" ON "AppSetting" ("group");

CREATE INDEX "CapturedMessage_idx_0" ON "CapturedMessage" ("channel", "createdAt");

CREATE INDEX "Product_idx_0" ON "Product" ("brandId");

CREATE INDEX "Product_idx_1" ON "Product" ("isAvailable", "isFeatured");

CREATE INDEX "Product_idx_2" ON "Product" ("status", "isAvailable");

CREATE INDEX "AttributeGroup_idx_0" ON "AttributeGroup" ("isActive", "sortOrder");

CREATE INDEX "AttributeDefinition_idx_0" ON "AttributeDefinition" ("isActive");

CREATE INDEX "AttributeDefinition_idx_1" ON "AttributeDefinition" ("groupId");

CREATE INDEX "AttributeOption_idx_0" ON "AttributeOption" ("definitionId", "sortOrder");

CREATE INDEX "CategoryAttribute_idx_0" ON "CategoryAttribute" ("attributeId");

CREATE INDEX "ProductAttributeValue_idx_0" ON "ProductAttributeValue" ("productId");

CREATE INDEX "ProductAttributeValue_idx_1" ON "ProductAttributeValue" ("definitionId", "optionId");

CREATE INDEX "ProductOption_idx_0" ON "ProductOption" ("productId", "sortOrder");

CREATE INDEX "ProductOptionValue_idx_0" ON "ProductOptionValue" ("optionId", "sortOrder");

CREATE INDEX "ProductVariant_idx_0" ON "ProductVariant" ("productId", "sortOrder");

CREATE INDEX "VariantOptionValue_idx_0" ON "VariantOptionValue" ("optionValueId");

CREATE INDEX "Category_idx_0" ON "Category" ("parentId", "sortOrder");

CREATE INDEX "ProductReview_idx_0" ON "ProductReview" ("userId");

CREATE INDEX "ProductReview_idx_1" ON "ProductReview" ("productId");

CREATE INDEX "Order_idx_0" ON "Order" ("userId");

CREATE INDEX "Order_idx_1" ON "Order" ("addressId");

CREATE INDEX "Order_idx_2" ON "Order" ("discountCodeId");

CREATE INDEX "Order_idx_3" ON "Order" ("createdAt");

CREATE INDEX "Order_idx_4" ON "Order" ("shippingMethodId");

CREATE INDEX "Order_idx_5" ON "Order" ("shippingCarrierId");

CREATE INDEX "Address_idx_0" ON "Address" ("userId");

CREATE INDEX "Notification_idx_0" ON "Notification" ("userId");

CREATE INDEX "Refund_idx_0" ON "Refund" ("orderId");

CREATE INDEX "Payment_idx_0" ON "Payment" ("userId");

CREATE INDEX "Payment_idx_1" ON "Payment" ("providerId");

CREATE INDEX "Payment_idx_2" ON "Payment" ("orderId");

CREATE INDEX "ShippingMethod_idx_0" ON "ShippingMethod" ("isActive", "sortOrder");

CREATE INDEX "ShippingMethod_idx_1" ON "ShippingMethod" ("carrierId");

CREATE INDEX "TaxRate_idx_0" ON "TaxRate" ("isActive", "priority");

CREATE INDEX "Error_idx_0" ON "Error" ("userId");

CREATE INDEX "File_idx_0" ON "File" ("userId");

CREATE INDEX "Blog_idx_0" ON "Blog" ("authorId");

CREATE INDEX "AuditLog_idx_0" ON "AuditLog" ("entityType", "entityId", "createdAt");

CREATE INDEX "AuditLog_idx_1" ON "AuditLog" ("actorId", "createdAt");

CREATE INDEX "AuditLog_idx_2" ON "AuditLog" ("action", "createdAt");
