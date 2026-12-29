import {
   catalogSyncErrorResponse,
   invalidProductSlugResponse,
   isSlugUniqueViolation,
   isUniqueConstraintViolation,
   productCatalogInclude,
   skuConflictResponse,
   slugConflictResponse,
} from '@/lib/admin-product-responses'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import {
   attributeValuesSchema,
   productOptionsSchema,
   productStatusSchema,
   productVariantsSchema,
} from '@/lib/catalog-schemas'
import { mediaUrlSchema } from '@/lib/media-url'
import { MAX_TOMAN } from '@/lib/money'
import prisma from '@/lib/prisma'
import {
   CatalogSyncError,
   findMissingRequiredAttributes,
   syncProductAttributeValues,
   syncProductVariants,
} from '@/lib/product-catalog-sync'
import { normalizeProductCategoryIds } from '@/lib/product-category-assignment'
import { productDetailFields, validPackagedWeight } from '@/lib/product-details'
import {
   INVALID_PRODUCT_SLUG,
   productSeoFields,
   resolveProductSlugForWrite,
} from '@/lib/product-seo'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { variantStockTotal } from '@/lib/variants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const TITLE_Z_STRING_TRIM_MIN_M_120 = 120
const DESCRIPTION_Z_STRING_MAX__5000 = 5000
const IMAGES_Z_ARRAY_MEDIA_URL__20 = 20
const KEYWORDS_Z_ARRAY_Z_STRING_60 = 60
const KEYWORDS_Z_ARRAY_Z_STRING_30 = 30
const STOCK_Z_NUMBER_INT_MIN_MA_1000000 = 1_000_000
const PACKAGED_WEIGHT_GRAMS = 'packagedWeightGrams' as const
const AT_LEAST_ONE_CATEGORY_IS_REQUIRED =
   'At least one category is required' as const
const CATEGORY_IDS = 'categoryIds' as const
const DISCOUNT_CANNOT_EXCEED_PRICE = 'Discount cannot exceed price' as const
const DISCOUNT = 'discount' as const
const REQUIRED_ATTRIBUTES_MISSING_2 = 'REQUIRED_ATTRIBUTES_MISSING' as const
const REQUIRED_ATTRIBUTES_ERROR = 'RequiredAttributesError' as const
const INVALID_PRODUCT_2 = 'INVALID_PRODUCT' as const
const PRODUCTS = 'products' as const
const READ = 'read' as const
const CATEGORY_ID = 'categoryId' as const
const IS_FEATURED = 'isFeatured' as const
const STATUS = 'status' as const
const TRUE = 'true' as const
const SORT_DESCENDING = 'desc' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const ADMIN_PRODUCTS_GET_2 = '[ADMIN_PRODUCTS_GET]' as const
const PRODUCTS_READ_FAILED_2 = 'PRODUCTS_READ_FAILED' as const
const WRITE = 'write' as const
const BRAND_OR_CATEGORY_NOT_FOUND_2 = 'BRAND_OR_CATEGORY_NOT_FOUND' as const
const PUBLISHED_2 = 'PUBLISHED' as const
const PRODUCT_CREATE_2 = 'PRODUCT_CREATE' as const
const PRODUCT = 'Product' as const
const ADMIN_PRODUCTS_POST_2 = '[ADMIN_PRODUCTS_POST]' as const
const PRODUCT_CREATE_FAILED_2 = 'PRODUCT_CREATE_FAILED' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_products_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const productSchema = z
   .object({
      ...productDetailFields,
      ...productSeoFields,
      title: z.string().trim().min(1).max(TITLE_Z_STRING_TRIM_MIN_M_120),
      description: z
         .string()
         .max(DESCRIPTION_Z_STRING_MAX__5000)
         .optional()
         .nullable(),
      images: z.array(mediaUrlSchema).max(IMAGES_Z_ARRAY_MEDIA_URL__20),
      keywords: z
         .array(z.string().trim().min(1).max(KEYWORDS_Z_ARRAY_Z_STRING_60))
         .max(KEYWORDS_Z_ARRAY_Z_STRING_30)
         .optional(),
      /* Whole Toman: the column is `Int`, so a fractional price would either
         be rejected by PostgreSQL or silently rounded. */
      price: z.number().int().positive().max(MAX_TOMAN),
      discount: z.number().int().min(0).max(MAX_TOMAN),
      stock: z.number().int().min(0).max(STOCK_Z_NUMBER_INT_MIN_MA_1000000),
      categoryId: z.string().min(1).optional(),
      categoryIds: z
         .array(z.string().min(1))
         .min(1)
         .max(IMAGES_Z_ARRAY_MEDIA_URL__20)
         .optional(),
      brandId: z.string().min(1),
      isFeatured: z.boolean().default(false),
      isAvailable: z.boolean().default(false),
      isFastDelivery: z.boolean().default(false),
      isPhysical: z.boolean().default(true),
      /* DRAFT vs PUBLISHED is a real state now, not a proxy for
         isAvailable: a draft is "unfinished", isAvailable is "visible". */
      status: productStatusSchema.optional(),
      attributeValues: attributeValuesSchema.optional(),
      options: productOptionsSchema.optional(),
      variants: productVariantsSchema.optional(),
   })
   .refine(validPackagedWeight, {
      error: runtimeT('errorLine58'),
      path: [PACKAGED_WEIGHT_GRAMS],
   })
   .refine(
      (value) =>
         Boolean(value.categoryId) || Boolean(value.categoryIds?.length),
      {
         error: AT_LEAST_ONE_CATEGORY_IS_REQUIRED,
         path: [CATEGORY_IDS],
      }
   )
   .refine((value) => value.discount <= value.price, {
      error: DISCOUNT_CANNOT_EXCEED_PRICE,
      path: [DISCOUNT],
   })

/** Thrown inside the create transaction to roll it back with a 422. */
class RequiredAttributesError extends Error {
   readonly missing: string[]

   constructor(missing: string[]) {
      super(REQUIRED_ATTRIBUTES_MISSING_2)
      this.name = REQUIRED_ATTRIBUTES_ERROR
      this.missing = missing
   }
}

/**
 * Resolve the slug a create will store, or the named response to send
 * instead. Empty slug means "generate from the title" (de-duplicated); an
 * explicit one is format-checked and must be free. Resolved before the
 * transaction so a 400/409 never opens a write.
 */
async function resolveCreateSlug(input: {
   title: string
   slug?: string | null
}): Promise<{ slug: string } | { response: NextResponse }> {
   const resolution = await resolveProductSlugForWrite({
      title: input.title,
      slug: input.slug,
      lookup: (slug) =>
         prisma.product.findFirst({ where: { slug }, select: { id: true } }),
   })
   if (resolution.ok) return { slug: resolution.slug }
   return {
      response:
         resolution.code === INVALID_PRODUCT_SLUG
            ? invalidProductSlugResponse()
            : slugConflictResponse(),
   }
}

function invalidProduct() {
   return NextResponse.json({ message: INVALID_PRODUCT_2 }, { status: 400 })
}

export async function GET(req: Request) {
   if (!(await requirePermission(req, PRODUCTS, READ))) return forbidden()

   try {
      const { searchParams } = new URL(req.url)
      const categoryId = searchParams.get(CATEGORY_ID)
      const featuredParam = searchParams.get(IS_FEATURED)
      const statusParam = searchParams.get(STATUS)
      const status =
         statusParam === null || statusParam === ''
            ? undefined
            : productStatusSchema.parse(statusParam)
      const products = await prisma.product.findMany({
         where: {
            ...(categoryId ? { categories: { some: { id: categoryId } } } : {}),
            ...(featuredParam === null
               ? {}
               : { isFeatured: featuredParam === TRUE }),
            ...(status ? { status } : {}),
         },
         include: { categories: true, brand: true },
         orderBy: { createdAt: SORT_DESCENDING },
      })

      return NextResponse.json(products, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(ADMIN_PRODUCTS_GET_2, error)
      return NextResponse.json(
         { message: PRODUCTS_READ_FAILED_2 },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const admin = await requirePermission(req, PRODUCTS, WRITE)
   if (!admin) return forbidden()

   try {
      const input = productSchema.parse(await req.json())
      /* The schema refine guarantees at least one of the two shapes below. */
      let categoryIds = [
         ...new Set([
            ...(input.categoryIds ?? []),
            ...(input.categoryId ? [input.categoryId] : []),
         ]),
      ]
      const [brand, categories] = await Promise.all([
         prisma.brand.findUnique({
            where: { id: input.brandId },
            select: { id: true },
         }),
         prisma.category.findMany({
            where: { id: { in: categoryIds } },
            select: { id: true },
         }),
      ])

      if (!brand || categories.length !== categoryIds.length) {
         return NextResponse.json(
            { message: BRAND_OR_CATEGORY_NOT_FOUND_2 },
            { status: 400 }
         )
      }

      const slugResolution = await resolveCreateSlug(input)
      if ('response' in slugResolution) return slugResolution.response

      categoryIds = await normalizeProductCategoryIds(categoryIds)

      const status = input.status ?? PUBLISHED_2
      const hasVariants = Boolean(input.variants?.length)

      const product = await prisma.$transaction(async (tx) => {
         const created = await tx.product.create({
            data: {
               title: input.title,
               description: input.description ?? null,
               slug: slugResolution.slug,
               seoTitle: input.seoTitle ?? null,
               seoDescription: input.seoDescription ?? null,
               images: input.images,
               videoUrl: input.videoUrl ?? null,
               weightGrams: input.weightGrams ?? null,
               packagedWeightGrams: input.packagedWeightGrams ?? null,
               preparationDays: input.preparationDays ?? null,
               keywords: input.keywords ?? [],
               price: input.price,
               discount: input.discount,
               /* With variants, stock is derived: the column mirrors the
                  sum of available variant stock (syncProductVariants keeps
                  it in step afterwards). */
               stock: hasVariants
                  ? variantStockTotal(
                       (input.variants ?? []).map((variant) => ({
                          stock: variant.stock ?? 0,
                          isAvailable: variant.isAvailable !== false,
                       }))
                    )
                  : input.stock,
               status,
               isFeatured: input.isFeatured,
               isAvailable: input.isAvailable,
               isFastDelivery: input.isFastDelivery,
               isPhysical: input.isPhysical,
               brand: { connect: { id: input.brandId } },
               categories: { connect: categoryIds.map((id) => ({ id })) },
            },
            include: productCatalogInclude,
         })

         if (input.attributeValues?.length) {
            await syncProductAttributeValues(
               tx,
               created.id,
               input.attributeValues
            )
         }
         if (hasVariants || input.options?.length) {
            await syncProductVariants(tx, created.id, {
               options: input.options ?? [],
               variants: input.variants ?? [],
            })
         }
         if (status === PUBLISHED_2) {
            const missing = await findMissingRequiredAttributes(
               tx,
               created.id,
               categoryIds
            )
            if (missing.length > 0) throw new RequiredAttributesError(missing)
         }

         /* A create has no diff to compare against, so the snapshot itself is
            the record: enough to answer "what did this admin add" without a
            join to a row that may since have changed. */
         await recordAudit(tx, {
            actorId: admin.id,
            actorRole: auditActorRole(admin.roles),
            action: PRODUCT_CREATE_2,
            entityType: PRODUCT,
            entityId: created.id,
            metadata: {
               title: created.title,
               slug: created.slug,
               status,
               hasVariants,
               categoryIds,
            },
         })

         return created
      })

      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(product, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError)
         return invalidProduct()
      if (error instanceof RequiredAttributesError) {
         return NextResponse.json(
            { message: error.message, missing: error.missing },
            { status: 422 }
         )
      }
      if (error instanceof CatalogSyncError)
         return catalogSyncErrorResponse(error)
      if (isSlugUniqueViolation(error)) return slugConflictResponse()
      if (isUniqueConstraintViolation(error)) return skuConflictResponse()
      console.error(ADMIN_PRODUCTS_POST_2, error)
      return NextResponse.json(
         { message: PRODUCT_CREATE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
