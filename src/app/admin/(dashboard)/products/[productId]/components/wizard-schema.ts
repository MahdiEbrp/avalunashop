import { MAX_TOMAN } from '@/lib/money'
import { validPackagedWeight } from '@/lib/product-details'
import { productSeoFields } from '@/lib/product-seo'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { isSafeVideoUrl } from '@/lib/video-media'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import * as z from 'zod'

const TITLE_MAX_LENGTH = 120
const DESCRIPTION_MAX_LENGTH = 5000
const KEYWORDS_MAX_LENGTH = 400
const IMAGES_MAX_COUNT = 20
const CATEGORIES_MAX_COUNT = 20
const STOCK_MAX = 1_000_000
const ATTRIBUTE_TEXT_MAX_LENGTH = 2000
const ATTRIBUTE_DATE_MAX_LENGTH = 40
const VIDEO_URL_MAX_LENGTH = 2048
const WEIGHT_MAX_GRAMS = 1_000_000
const PREPARATION_MAX_DAYS = 365
const PACKAGED_WEIGHT_GRAMS = 'packagedWeightGrams' as const
const DISCOUNT = 'discount' as const
/* Operators type keyword lists with the Persian comma «،» (and paste
   semicolon- or newline-separated lists); counting only the English comma
   made a five-keyword Persian list score as one keyword. */
const KEYWORD_SEPARATOR = /[,،؛;\n\r]+/
const ADMIN_PRODUCTS = 'adminProducts' as const

/* Every message the wizard can surface is Persian and names the fix, never a
   raw zod default or an internal code. The schema is built once at module
   load, so the translator is the runtime one over the same fa.json the
   components read. */
const t = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: ADMIN_PRODUCTS,
})
const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
const packagedWeightT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace:
      'hardcodeMigration.app_admin_dashboard_products_productId_components_wizard_schema',
})

const titleRequired = t('validationTitleRequired')
const descriptionTooLong = t('validationDescriptionTooLong', {
   max: nf.format(DESCRIPTION_MAX_LENGTH),
})
const keywordsTooLong = t('validationKeywordsTooLong', {
   max: nf.format(KEYWORDS_MAX_LENGTH),
})
const imagesTooMany = t('validationImagesTooMany', {
   max: nf.format(IMAGES_MAX_COUNT),
})
const categoryRequired = t('validationCategoryRequired')
const brandRequired = t('validationBrandRequired')
const attributeTooLong = t('validationAttributeTooLong', {
   max: nf.format(ATTRIBUTE_TEXT_MAX_LENGTH),
})
const genericInvalid = t('validationGeneric')
const genericString = z.string({ error: genericInvalid })
const genericBoolean = z.boolean({ error: genericInvalid })

/* Draft shapes for the specs & variants step. They mirror the types in
   `@/lib/product-wizard` / `@/lib/variants`; the zod schemas below are the
   react-hook-form source of truth, so `z.infer` must stay assignable to
   those draft types. */

export const wizardSteps = [
   'basic',
   'media',
   'pricing',
   'organization',
   'specs',
   /* The variants step is separate: the spec fields describe the product,
      the variant axes decide how many SKUs exist and what each one costs.
      Mixing them in one scroll made it easy to add an axis after filling
      prices and silently regenerate the matrix. */
   'variants',
   'review',
] as const
export type WizardStep = (typeof wizardSteps)[number]

export const formSchema = z
   .object({
      ...productSeoFields,
      /* The detail fields mirror `productDetailFields` in
         `@/lib/product-details` (same limits, same video rule) but carry
         Persian messages: the shared copy also serves the API, whose error
         payloads are codes, while these strings land under the inputs. */
      videoUrl: z
         .string({ error: t('validationVideo') })
         .trim()
         .max(VIDEO_URL_MAX_LENGTH, t('validationVideo'))
         .refine(isSafeVideoUrl, t('validationVideo'))
         .nullable()
         .optional(),
      weightGrams: z
         .number({ error: t('validationWeight') })
         .int(t('validationWeight'))
         .min(1, t('validationWeight'))
         .max(WEIGHT_MAX_GRAMS, t('validationWeightTooLarge'))
         .nullable()
         .optional(),
      packagedWeightGrams: z
         .number({ error: t('validationWeight') })
         .int(t('validationWeight'))
         .min(1, t('validationWeight'))
         .max(WEIGHT_MAX_GRAMS, t('validationWeightTooLarge'))
         .nullable()
         .optional(),
      preparationDays: z
         .number({ error: t('validationPreparation') })
         .int(t('validationPreparation'))
         .min(0, t('validationPreparation'))
         .max(
            PREPARATION_MAX_DAYS,
            t('validationPreparationTooLarge', {
               max: nf.format(PREPARATION_MAX_DAYS),
            })
         )
         .nullable()
         .optional(),
      title: z
         .string({ error: titleRequired })
         .trim()
         .min(1, titleRequired)
         .max(
            TITLE_MAX_LENGTH,
            t('validationTitleTooLong', { max: nf.format(TITLE_MAX_LENGTH) })
         ),
      description: z
         .string({ error: descriptionTooLong })
         .max(DESCRIPTION_MAX_LENGTH, descriptionTooLong)
         .nullable()
         .optional(),
      /* Comma separated in the UI, split before submission. */
      keywords: z
         .string({ error: keywordsTooLong })
         .max(KEYWORDS_MAX_LENGTH, keywordsTooLong)
         .optional(),
      images: z
         .array(z.string({ error: imagesTooMany }), { error: imagesTooMany })
         .max(IMAGES_MAX_COUNT, imagesTooMany),
      price: z.coerce
         .number({ error: t('validationPrice') })
         .int(t('validationPrice'))
         .min(1, t('validationPrice'))
         .max(MAX_TOMAN, t('validationPriceTooLarge')),
      discount: z.coerce
         .number({ error: t('validationDiscount') })
         .int(t('validationDiscount'))
         .min(0, t('validationDiscount'))
         .max(MAX_TOMAN, t('validationDiscountTooLarge')),
      stock: z.coerce
         .number({ error: t('validationStock') })
         .int(t('validationStock'))
         .min(0, t('validationStock'))
         .max(
            STOCK_MAX,
            t('validationStockTooLarge', { max: nf.format(STOCK_MAX) })
         ),
      categoryIds: z
         .array(
            z.string({ error: categoryRequired }).min(1, categoryRequired),
            { error: categoryRequired }
         )
         .min(1, categoryRequired)
         .max(
            CATEGORIES_MAX_COUNT,
            t('validationCategoriesTooMany', {
               max: nf.format(CATEGORIES_MAX_COUNT),
            })
         ),
      brandId: z.string({ error: brandRequired }).min(1, brandRequired),
      isFeatured: genericBoolean.default(false).optional(),
      isFastDelivery: genericBoolean.default(false).optional(),
      isPhysical: genericBoolean.default(true).optional(),
      /* Specs & variants — all optional: a product without attributes or
         variants is perfectly valid, the step just has nothing to show. */
      attributes: z
         .array(
            z.object({
               definitionId: z
                  .string({ error: attributeTooLong })
                  .min(1, attributeTooLong),
               text: z
                  .string({ error: attributeTooLong })
                  .max(ATTRIBUTE_TEXT_MAX_LENGTH, attributeTooLong)
                  .optional(),
               number: z.number({ error: attributeTooLong }).optional(),
               boolean: genericBoolean.optional(),
               date: z
                  .string({ error: attributeTooLong })
                  .max(
                     ATTRIBUTE_DATE_MAX_LENGTH,
                     t('validationAttributeTooLong', {
                        max: nf.format(ATTRIBUTE_DATE_MAX_LENGTH),
                     })
                  )
                  .optional(),
               optionIds: z
                  .array(
                     z
                        .string({ error: attributeTooLong })
                        .min(1, attributeTooLong),
                     { error: attributeTooLong }
                  )
                  .optional(),
            }),
            { error: attributeTooLong }
         )
         .optional(),
      options: z
         .array(
            z.object({
               id: genericString.optional(),
               title: genericString,
               values: z.array(
                  z.object({
                     id: genericString.optional(),
                     value: genericString,
                     colorCode: genericString.optional(),
                  }),
                  { error: genericInvalid }
               ),
            }),
            { error: genericInvalid }
         )
         .optional(),
      variants: z
         .array(
            z.object({
               id: genericString.nullish(),
               values: z.array(genericString, { error: genericInvalid }),
               sku: genericString.nullish(),
               price: z
                  .number({ error: t('validationVariantNumber') })
                  .nullish(),
               discount: z
                  .number({ error: t('validationVariantNumber') })
                  .nullish(),
               stock: z
                  .number({ error: t('validationVariantNumber') })
                  .optional(),
               isAvailable: genericBoolean.optional(),
               /* Optional gallery image for this combination. */
               image: genericString.nullish(),
            }),
            { error: genericInvalid }
         )
         .optional(),
   })
   .refine(validPackagedWeight, {
      message: packagedWeightT('messageLine87'),
      path: [PACKAGED_WEIGHT_GRAMS],
   })
   .refine((value) => value.discount <= value.price, {
      message: t('discountExceedsPrice'),
      path: [DISCOUNT],
   })

export type ProductFormValues = z.infer<typeof formSchema>

/** Fields validated before entering the next step. */
export const stepFields: Record<
   Exclude<WizardStep, 'review'>,
   (keyof ProductFormValues)[]
> = {
   basic: [
      'title',
      'description',
      'slug',
      'seoTitle',
      'seoDescription',
      'keywords',
      'brandId',
      'weightGrams',
      'packagedWeightGrams',
      'preparationDays',
   ],
   media: ['images', 'videoUrl'],
   pricing: ['price', 'discount', 'stock'],
   organization: ['categoryIds'],
   /* Every specs field is optional, so this never blocks navigation — it
      exists so a malformed draft (never produced by the UI) would jump here. */
   specs: ['attributes'],
   /* An axis without values would produce no rows; the step shows the
      combination cap and the generated matrix. */
   variants: ['options', 'variants'],
}

export function splitKeywords(raw?: string): string[] {
   if (!raw) return []
   return [
      ...new Set(
         raw
            .split(KEYWORD_SEPARATOR)
            .map((part) => part.trim())
            .filter(Boolean)
      ),
   ]
}
