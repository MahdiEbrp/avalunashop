import {
   invalidProductSlugResponse,
   isSlugUniqueViolation,
   isUniqueConstraintViolation,
   productCatalogInclude,
   skuConflictResponse,
   slugConflictResponse,
} from '@/lib/admin-product-responses'
import {
   auditActorRole,
   diffFields,
   recordAudit,
   scanAuditableFields,
} from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import {
   attributeValuesSchema,
   productOptionsSchema,
   productStatusSchema,
   productVariantsSchema,
} from '@/lib/catalog-schemas'
import { mediaUrlSchema } from '@/lib/media-url'
import { MAX_TOMAN, findPriceRuleViolation } from '@/lib/money'
import prisma from '@/lib/prisma'
import {
   CONFLICT_SYNC_CODES,
   CatalogSyncError,
   findPublishGateViolations,
   syncProductAttributeValues,
   syncProductVariants,
} from '@/lib/product-catalog-sync'
import { normalizeProductCategoryIds } from '@/lib/product-category-assignment'
import { productDetailFields, validPackagedWeight } from '@/lib/product-details'
import { archiveReason, mustArchiveProduct } from '@/lib/product-lifecycle'
import {
   INVALID_PRODUCT_SLUG,
   productSeoFields,
   resolveProductSlugForWrite,
} from '@/lib/product-seo'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_120 = 120
const LIMIT_5000 = 5000
const LIMIT_20 = 20
const LIMIT_60 = 60
const LIMIT_30 = 30
const LIMIT_1000000 = 1_000_000
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const SORT_ASCENDING = 'asc' as const
const VARIANT_SHAPE_2 = 'VARIANT_SHAPE' as const
const REQUIRED_ATTRIBUTES_MISSING_2 = 'REQUIRED_ATTRIBUTES_MISSING' as const
const REQUIRED_ATTRIBUTES_ERROR = 'RequiredAttributesError' as const
const BRAND_NOT_FOUND_2 = 'BRAND_NOT_FOUND' as const
const CATEGORY_NOT_FOUND_2 = 'CATEGORY_NOT_FOUND' as const
const PRODUCTS = 'products' as const
const READ = 'read' as const
const PRODUCT_ID_REQUIRED_2 = 'PRODUCT_ID_REQUIRED' as const
const PRODUCT_NOT_FOUND_2 = 'PRODUCT_NOT_FOUND' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const ADMIN_PRODUCT_GET_2 = '[ADMIN_PRODUCT_GET]' as const
const PRODUCT_READ_FAILED_2 = 'PRODUCT_READ_FAILED' as const
const ATTRIBUTE_VALUES = 'attributeValues' as const
const VARIANTS = 'variants' as const
const PRODUCT_UPDATE_2 = 'PRODUCT_UPDATE' as const
const PRODUCT = 'Product' as const
const INVALID_PRODUCT_2 = 'INVALID_PRODUCT' as const
const HTTP_CONFLICT_STATUS = 409
const HTTP_BAD_REQUEST_STATUS = 400
const ADMIN_PRODUCT_PATCH_2 = '[ADMIN_PRODUCT_PATCH]' as const
const PRODUCT_UPDATE_FAILED_2 = 'PRODUCT_UPDATE_FAILED' as const
const WRITE = 'write' as const
const INVALID_PACKAGED_WEIGHT_2 = 'INVALID_PACKAGED_WEIGHT' as const
const PERMANENT = 'permanent' as const
const PERMANENT_DELETE_QUERY_VALUE = '1' as const
const PRODUCT_HAS_ORDERS_2 = 'PRODUCT_HAS_ORDERS' as const
const ARCHIVED_2 = 'ARCHIVED' as const
const PRODUCT_ARCHIVE_2 = 'PRODUCT_ARCHIVE' as const
const PRODUCT_DELETE_2 = 'PRODUCT_DELETE' as const
const ADMIN_PRODUCT_DELETE_2 = '[ADMIN_PRODUCT_DELETE]' as const
const PRODUCT_DELETE_FAILED_2 = 'PRODUCT_DELETE_FAILED' as const

interface RouteContext {
   params: Promise<{ productId: string }>
}

const productPatchSchema = z
   .object({
      ...productDetailFields,
      ...productSeoFields,
      title: z.string().trim().min(1).max(LIMIT_120).optional(),
      description: z.string().max(LIMIT_5000).nullable().optional(),
      images: z.array(mediaUrlSchema).max(LIMIT_20).optional(),
      keywords: z
         .array(z.string().trim().min(1).max(LIMIT_60))
         .max(LIMIT_30)
         .optional(),
      price: z.number().int().positive().max(MAX_TOMAN).optional(),
      discount: z.number().int().min(0).max(MAX_TOMAN).optional(),
      stock: z.number().int().min(0).max(LIMIT_1000000).optional(),
      categoryId: z.string().min(1).optional(),
      categoryIds: z.array(z.string().min(1)).min(1).max(LIMIT_20).optional(),
      brandId: z.string().min(1).optional(),
      isFeatured: z.boolean().optional(),
      isAvailable: z.boolean().optional(),
      isFastDelivery: z.boolean().optional(),
      isPhysical: z.boolean().optional(),
      status: productStatusSchema.optional(),
      /* The wizard always submits the COMPLETE catalog state, so these are
         replace-semantics: omit a field to leave it untouched, submit it to
         sync the whole set (empty array clears). */
      attributeValues: attributeValuesSchema.optional(),
      options: productOptionsSchema.optional(),
      variants: productVariantsSchema.optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      error: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

type ProductPatchInput = z.infer<typeof productPatchSchema>

/** The two halves of the catalog state, as the sync function takes them. */
type OptionsHalf = NonNullable<ProductPatchInput['options']>
type VariantsHalf = NonNullable<ProductPatchInput['variants']>

/* The transaction client is whatever `syncProductVariants` accepts. Naming it
   this way avoids a second import of the generated Prisma namespace, which is
   absent until `prisma generate` has run. */
type CatalogTx = Parameters<typeof syncProductVariants>[0]

/**
 * Read the half of the catalog state a PATCH did not send.
 *
 * `options` (the axes) and `variants` (the combinations) are one state split
 * across two arrays: a variant names one value per axis, so syncing variants
 * against an empty axis list is meaningless. A partial PATCH therefore cannot
 * be applied to one half alone — the other half has to come from the database.
 *
 * This is what makes "omit a field to leave it untouched" true. It replaces an
 * earlier `input.options ?? []`, which silently cleared the axes whenever a
 * caller sent only `variants`. The wizard always submits both, so the bug never
 * showed up in the UI — only in the contract, and in any client that trusted it.
 */
async function loadMissingCatalogHalf(
   tx: CatalogTx,
   productId: string,
   input: Pick<ProductPatchInput, 'options' | 'variants'>
): Promise<{ options: OptionsHalf; variants: VariantsHalf }> {
   /* Both halves present is the common case (the wizard always sends them),
      and it needs no query at all. */
   const sentOptions = input.options
   const sentVariants = input.variants
   if (sentOptions !== undefined && sentVariants !== undefined) {
      return { options: sentOptions, variants: sentVariants }
   }

   const stored = await tx.product.findUnique({
      where: { id: productId },
      select: {
         options: {
            orderBy: { sortOrder: SORT_ASCENDING },
            select: {
               id: true,
               title: true,
               values: {
                  orderBy: { sortOrder: SORT_ASCENDING },
                  select: { id: true, value: true, colorCode: true },
               },
            },
         },
         variants: {
            orderBy: { id: SORT_ASCENDING },
            select: {
               id: true,
               sku: true,
               price: true,
               discount: true,
               stock: true,
               image: true,
               isAvailable: true,
               optionValues: {
                  select: {
                     optionValue: { select: { id: true, value: true } },
                  },
               },
            },
         },
      },
   })
   if (!stored) throw new CatalogSyncError(VARIANT_SHAPE_2)

   /* Values are addressed positionally by the sync function: one string per
      axis, in the order the axes are listed. Rebuilding them from the stored
      rows keeps that alignment, which is why the options are ordered above. */
   type StoredOption = (typeof stored.options)[number]
   type StoredVariant = (typeof stored.variants)[number]

   const options = stored.options.map((option: StoredOption) => ({
      id: option.id,
      title: option.title,
      values: option.values.map((value: StoredOption['values'][number]) => ({
         id: value.id,
         value: value.value,
         colorCode: value.colorCode,
      })),
   }))

   /* A stored variant links to option values, not to axes. Resolve each link
      back to its axis so the values can be re-emitted in axis order — the
      alignment the sync function relies on. */
   const axisOfValue = new Map<string, number>()
   for (const [axis, option] of options.entries()) {
      for (const value of option.values) {
         /* `id` is always selected, so it is present on a row that came from
            the database; `value.id` is tightened to a string above. */
         axisOfValue.set(value.id, axis)
      }
   }

   const variants: VariantsHalf = stored.variants.map(
      (variant: StoredVariant) => {
         const values: string[] = Array.from({ length: options.length })
         for (const link of variant.optionValues) {
            const axis = axisOfValue.get(link.optionValue.id)
            /* A variant bound to an axis that no longer exists is already
               broken data. Sending it back through the sync would fail with a
               vaguer error, so name the real problem. */
            if (axis === undefined) {
               throw new CatalogSyncError(VARIANT_SHAPE_2)
            }
            values[axis] = link.optionValue.value
         }
         return {
            id: variant.id,
            sku: variant.sku,
            price: variant.price,
            discount: variant.discount,
            stock: variant.stock,
            image: variant.image,
            isAvailable: variant.isAvailable,
            values,
         }
      }
   )

   return {
      options: sentOptions ?? options,
      variants: sentVariants ?? variants,
   }
}

/** Thrown inside the patch transaction to roll it back with a 422. */
class RequiredAttributesError extends Error {
   readonly missing: string[]

   constructor(missing: string[]) {
      super(REQUIRED_ATTRIBUTES_MISSING_2)
      this.name = REQUIRED_ATTRIBUTES_ERROR
      this.missing = missing
   }
}

async function verifyRelationsExist(input: ProductPatchInput) {
   if (input.brandId) {
      const brand = await prisma.brand.findUnique({
         where: { id: input.brandId },
         select: { id: true },
      })
      if (!brand) {
         return NextResponse.json(
            { message: BRAND_NOT_FOUND_2 },
            { status: 400 }
         )
      }
   }
   const categoryIds =
      input.categoryIds ?? (input.categoryId ? [input.categoryId] : [])
   if (categoryIds.length > 0) {
      const categories = await prisma.category.findMany({
         where: { id: { in: categoryIds } },
         select: { id: true },
      })
      if (categories.length !== categoryIds.length) {
         return NextResponse.json(
            { message: CATEGORY_NOT_FOUND_2 },
            { status: 400 }
         )
      }
   }
   return null
}

function buildProductUpdateData(
   input: ProductPatchInput,
   stock: number,
   variantCount: number
) {
   const {
      categoryId,
      categoryIds,
      brandId,
      status,
      attributeValues,
      options,
      variants,
      stock: _submittedStock,
      ...fields
   } = input
   const resolvedCategoryIds = categoryIds ?? (categoryId ? [categoryId] : [])
   return {
      ...fields,
      /* With variants the column is derived (syncProductVariants wrote the
         sum); a submitted manual stock must not overwrite it. Without
         variants the submitted stock is the stock. */
      ...(variantCount === 0 && _submittedStock !== undefined
         ? { stock: _submittedStock }
         : {}),
      ...(status === undefined ? {} : { status }),
      ...(brandId ? { brand: { connect: { id: brandId } } } : {}),
      ...(resolvedCategoryIds.length > 0
         ? { categories: { set: resolvedCategoryIds.map((id) => ({ id })) } }
         : {}),
      /* Legacy guard for variant-less products: stock 0 means unbuyable.
         With variants, per-variant stock is the single source of truth and
         the product column must not shadow it. */
      ...(input.stock !== undefined && stock === 0 && variantCount === 0
         ? { isAvailable: false }
         : {}),
   }
}

export async function GET(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, PRODUCTS, READ))) return forbidden()

   try {
      const { productId } = await context.params
      if (!productId)
         return NextResponse.json(
            { message: PRODUCT_ID_REQUIRED_2 },
            { status: 400 }
         )
      const product = await prisma.product.findUnique({
         where: { id: productId },
         include: productCatalogInclude,
      })
      if (!product)
         return NextResponse.json(
            { message: PRODUCT_NOT_FOUND_2 },
            { status: 404 }
         )

      return NextResponse.json(product, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(ADMIN_PRODUCT_GET_2, error)
      return NextResponse.json(
         { message: PRODUCT_READ_FAILED_2 },
         { status: 500 }
      )
   }
}

/**
 * The publish gate asks about the product's state AFTER this save, not about
 * what the request happened to mention.
 *
 * It used to run only when `status` was present, so `PATCH { attributeValues:
 * [] }` on an already-published product cleared its required values and left it
 * published — the request never said "PUBLISHED", so nothing checked. Running it
 * after the relation writes means `attributeValues` in this same request is
 * already reflected.
 */
async function assertPublishGate(
   tx: CatalogTx,
   productId: string,
   input: ProductPatchInput,
   existing: { status: string }
): Promise<void> {
   const categoryRows = await tx.product.findUnique({
      where: { id: productId },
      select: { categories: { select: { id: true } } },
   })
   const categoryIds =
      input.categoryIds ??
      (input.categoryId
         ? [input.categoryId]
         : (categoryRows?.categories.map((row) => row.id) ?? []))
   const missing = await findPublishGateViolations(tx, productId, {
      resultingStatus: input.status ?? existing.status,
      categoryIds,
   })
   if (missing.length > 0) throw new RequiredAttributesError(missing)
}

/**
 * The write half of a product PATCH.
 *
 * Extracted from the route so the handler reads as request → validate → apply:
 * the transaction touches four relations, the publish gate and the audit trail,
 * and inlining all of that pushed the handler past the complexity budget.
 */
async function applyProductPatch(
   tx: CatalogTx,
   productId: string,
   input: ProductPatchInput,
   existing: { status: string },
   admin: string,
   adminRoles: readonly string[],
   stock: number
) {
   if (input.attributeValues !== undefined) {
      await syncProductAttributeValues(tx, productId, input.attributeValues)
   }
   if (input.options !== undefined || input.variants !== undefined) {
      /* Each half can be sent alone, and the other half is then read
            back from the database rather than replaced with `[]`. */
      await syncProductVariants(
         tx,
         productId,
         await loadMissingCatalogHalf(tx, productId, input)
      )
   }
   const variantCount = await tx.productVariant.count({
      where: { productId },
   })

   const updated = await tx.product.update({
      where: { id: productId },
      data: buildProductUpdateData(input, stock, variantCount),
   })

   await assertPublishGate(tx, productId, input, existing)

   /* The diff is built from the scalars this route can change. Relation
         writes (`attributeValues`, `variants`) are not diffed field by field
         — a deep structural compare would be noise — but their occurrence is
         recorded in `metadata` so the trail never suggests the save touched
         only the columns shown. */
   const changes = diffFields(
      scanAuditableFields(existing),
      scanAuditableFields(updated)
   )
   const relationsTouched = [
      input.attributeValues === undefined ? null : ATTRIBUTE_VALUES,
      input.options === undefined && input.variants === undefined
         ? null
         : VARIANTS,
   ].filter(
      (name): name is typeof ATTRIBUTE_VALUES | typeof VARIANTS => name !== null
   )

   if (changes || relationsTouched.length > 0) {
      await recordAudit(tx, {
         actorId: admin,
         actorRole: auditActorRole(adminRoles),
         action: PRODUCT_UPDATE_2,
         entityType: PRODUCT,
         entityId: productId,
         changes,
         metadata: relationsTouched.length > 0 ? { relationsTouched } : null,
      })
   }

   return updated
}

/**
 * Map every failure a PATCH can raise onto its status code.
 *
 * Extracted so the handler reads as one try/catch over one operation; each
 * branch here is a decision about what the admin sees, and they belong together.
 */
function productPatchErrorResponse(error: unknown) {
   if (error instanceof SyntaxError || error instanceof ZodError) {
      return NextResponse.json({ message: INVALID_PRODUCT_2 }, { status: 400 })
   }
   if (error instanceof RequiredAttributesError) {
      return NextResponse.json(
         { message: error.message, missing: error.missing },
         { status: 422 }
      )
   }
   if (error instanceof CatalogSyncError) {
      return NextResponse.json(
         { message: error.code },
         {
            status: CONFLICT_SYNC_CODES.includes(error.code)
               ? HTTP_CONFLICT_STATUS
               : HTTP_BAD_REQUEST_STATUS,
         }
      )
   }
   /* A SKU taken by another product, or by a concurrent save, only surfaces
      at the unique index. It is a conflict the admin can fix, not a server
      fault, so it answers 409 like every other path does. */
   if (isSlugUniqueViolation(error)) return slugConflictResponse()
   if (isUniqueConstraintViolation(error)) return skuConflictResponse()
   console.error(ADMIN_PRODUCT_PATCH_2, error)
   return NextResponse.json(
      { message: PRODUCT_UPDATE_FAILED_2 },
      { status: 500 }
   )
}

/**
 * Resolve a sent slug in place, or return the named response to send.
 * Only a sent slug is resolved: omitting it leaves the stored slug
 * untouched (a title-only PATCH must not move the URL), while an empty one
 * regenerates from the resulting title.
 */
async function resolvePatchSlug(
   input: ProductPatchInput,
   existing: { title: string },
   productId: string
): Promise<NextResponse | null> {
   if (input.slug === undefined) return null
   const resolution = await resolveProductSlugForWrite({
      title: input.title ?? existing.title,
      slug: input.slug,
      excludeProductId: productId,
      lookup: (slug) =>
         prisma.product.findFirst({ where: { slug }, select: { id: true } }),
   })
   if (!resolution.ok) {
      return resolution.code === INVALID_PRODUCT_SLUG
         ? invalidProductSlugResponse()
         : slugConflictResponse()
   }
   input.slug = resolution.slug
   return null
}

async function PATCHImpl(req: Request, context: RouteContext) {
   const admin = await requirePermission(req, PRODUCTS, WRITE)
   if (!admin) return forbidden()

   try {
      const { productId } = await context.params
      if (!productId)
         return NextResponse.json(
            { message: PRODUCT_ID_REQUIRED_2 },
            { status: 400 }
         )
      const input = productPatchSchema.parse(await req.json())
      const existing = await prisma.product.findUnique({
         where: { id: productId },
         select: {
            id: true,
            title: true,
            description: true,
            /* Auditable (see `scanAuditableFields`): without these the diff
               would report null→value on every save. */
            slug: true,
            seoTitle: true,
            seoDescription: true,
            price: true,
            discount: true,
            stock: true,
            status: true,
            isAvailable: true,
            isFeatured: true,
            isFastDelivery: true,
            isPhysical: true,
            brandId: true,
            weightGrams: true,
            packagedWeightGrams: true,
         },
      })
      if (!existing)
         return NextResponse.json(
            { message: PRODUCT_NOT_FOUND_2 },
            { status: 404 }
         )

      if (
         !validPackagedWeight({
            weightGrams:
               input.weightGrams === undefined
                  ? existing.weightGrams
                  : input.weightGrams,
            packagedWeightGrams:
               input.packagedWeightGrams === undefined
                  ? existing.packagedWeightGrams
                  : input.packagedWeightGrams,
         })
      )
         return NextResponse.json(
            { message: INVALID_PACKAGED_WEIGHT_2 },
            { status: 400 }
         )

      const price = input.price ?? existing.price
      const discount = input.discount ?? existing.discount
      const stock = input.stock ?? existing.stock
      /* Shared with the create route so the two can never disagree again;
         this is the rule the DB CHECK enforces as the last line. */
      const priceViolation = findPriceRuleViolation(price, discount)
      if (priceViolation) {
         return NextResponse.json({ message: priceViolation }, { status: 400 })
      }

      const relationError = await verifyRelationsExist(input)
      if (relationError) return relationError
      if (input.categoryIds) {
         input.categoryIds = await normalizeProductCategoryIds(
            input.categoryIds
         )
      }

      const slugError = await resolvePatchSlug(input, existing, productId)
      if (slugError) return slugError

      await prisma.$transaction(async (tx) => {
         await applyProductPatch(
            tx,
            productId,
            input,
            existing,
            admin.id,
            admin.roles,
            stock
         )
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      const fresh = await prisma.product.findUnique({
         where: { id: productId },
         include: productCatalogInclude,
      })
      return NextResponse.json(fresh)
   } catch (error) {
      return productPatchErrorResponse(error)
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   const admin = await requirePermission(req, PRODUCTS, WRITE)
   if (!admin) return forbidden()

   try {
      const { productId } = await context.params
      if (!productId)
         return NextResponse.json(
            { message: PRODUCT_ID_REQUIRED_2 },
            { status: 400 }
         )
      const existing = await prisma.product.findUnique({
         where: { id: productId },
         select: { id: true, title: true, status: true },
      })
      if (!existing)
         return NextResponse.json(
            { message: PRODUCT_NOT_FOUND_2 },
            { status: 404 }
         )

      /* Only history blocks a delete. A cart line or a wishlist entry is a
         statement of intent, not a record of anything that happened — letting
         one abandoned cart pin a product forever was the bug this fixes. Their
         counts are still read, because deleting the product takes them with it
         and the audit entry says how many. */
      const [orders, reviews, cartItems, wishlists] = await Promise.all([
         prisma.orderItem.count({ where: { productId } }),
         prisma.productReview.count({ where: { productId } }),
         prisma.cartItem.count({ where: { productId } }),
         prisma.user.count({
            where: { wishlist: { some: { id: productId } } },
         }),
      ])

      const permanent =
         new URL(req.url).searchParams.get(PERMANENT) ===
         PERMANENT_DELETE_QUERY_VALUE
      if (permanent && orders > 0) {
         return NextResponse.json(
            { message: PRODUCT_HAS_ORDERS_2 },
            { status: 409 }
         )
      }

      if (!permanent && mustArchiveProduct({ orders, reviews })) {
         const product = await prisma.$transaction(async (tx) => {
            const archived = await tx.product.update({
               where: { id: productId },
               data: {
                  isAvailable: false,
                  stock: 0,
                  status: ARCHIVED_2,
               },
               select: {
                  id: true,
                  isAvailable: true,
                  stock: true,
                  status: true,
               },
            })

            /* Archiving is not a delete, but it is irreversible from the UI —
               the trail records that a human chose it, and why it happened
               rather than a hard delete. */
            await recordAudit(tx, {
               actorId: admin.id,
               actorRole: auditActorRole(admin.roles),
               action: PRODUCT_ARCHIVE_2,
               entityType: PRODUCT,
               entityId: productId,
               changes: { status: { from: existing.status, to: ARCHIVED_2 } },
               metadata: {
                  ...archiveReason({ orders, reviews }),
                  /* Intent rows are recorded too: they are about to be
                     orphaned by the archive, and an operator wondering why a
                     cart is empty deserves an answer. */
                  orphanedIntent: { cartItems, wishlists },
               },
            })

            return archived
         })
         revalidateTag(CATALOG_TAG, { expire: 0 })
         return NextResponse.json({ ...product, archived: true })
      }

      await prisma.$transaction(async (tx) => {
         /* The intent rows are deleted explicitly rather than relying on the
            foreign keys: `CartItem.productId` and the wishlist join are both
            RESTRICT in `schema.prisma`, so the delete would fail on any cart
            that still holds the product. Doing it here keeps the rule visible
            in the code that owns it, and the counts are recorded because the
            trail is the only place that will remember them. */
         await tx.cartItem.deleteMany({ where: { productId } })
         /* The wishlist is an implicit m2m join (`_Wishlist`); there is no
            Prisma model for the row. `updateMany` cannot write a nested
            relation, so the users holding the product are disconnected one by
            one — bounded by the number of people who wishlisted one product. */
         const wishlistedBy = await tx.user.findMany({
            where: { wishlist: { some: { id: productId } } },
            select: { id: true },
         })
         await Promise.all(
            wishlistedBy.map((user) =>
               tx.user.update({
                  where: { id: user.id },
                  data: { wishlist: { disconnect: { id: productId } } },
               })
            )
         )
         if (permanent)
            await tx.productReview.deleteMany({ where: { productId } })
         await tx.product.delete({ where: { id: productId } })
         await recordAudit(tx, {
            actorId: admin.id,
            actorRole: auditActorRole(admin.roles),
            action: PRODUCT_DELETE_2,
            entityType: PRODUCT,
            entityId: productId,
            metadata: {
               title: existing.title,
               removedIntent: { cartItems, wishlists },
               removedReviews: permanent ? reviews : 0,
            },
         })
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ deleted: true })
   } catch (error) {
      console.error(ADMIN_PRODUCT_DELETE_2, error)
      return NextResponse.json(
         { message: PRODUCT_DELETE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
