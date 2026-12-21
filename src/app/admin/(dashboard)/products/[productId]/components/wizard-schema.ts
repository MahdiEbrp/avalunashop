import { MAX_TOMAN } from '@/lib/money'
import { productDetailFields, validPackagedWeight } from '@/lib/product-details'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import * as z from 'zod'

const TITLE_Z_STRING_TRIM_MIN_M_120 = 120
const DESCRIPTION_Z_STRING_MAX__5000 = 5000
const HTTP_BAD_REQUEST_STATUS = 400
const IMAGES_Z_STRING_ARRAY_MAX_20 = 20
const STOCK_Z_COERCE_NUMBER_INT_1000000 = 1_000_000
const TEXT_Z_STRING_MAX_OPTIONA_2000 = 2000
const DATE_Z_STRING_MAX_OPTIONA_40 = 40
const PACKAGED_WEIGHT_GRAMS = 'packagedWeightGrams' as const
const DISCOUNT_EXCEEDS_PRICE = 'discountExceedsPrice' as const
const DISCOUNT = 'discount' as const
const COMMA_SEPARATOR = ',' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_products_productId_components_wizard_schema' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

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
   /* «تنوع‌ها» is its own step: the spec fields describe the product, the
      variant axes decide how many SKUs exist and what each one costs. Mixing
      them in one scroll made it easy to add an axis after filling prices and
      silently regenerate the matrix. */
   'variants',
   'review',
] as const
export type WizardStep = (typeof wizardSteps)[number]

export const formSchema = z
   .object({
      ...productDetailFields,
      title: z.string().trim().min(1).max(TITLE_Z_STRING_TRIM_MIN_M_120),
      description: z
         .string()
         .max(DESCRIPTION_Z_STRING_MAX__5000)
         .nullable()
         .optional(),
      /* Comma separated in the UI, split before submission. */
      keywords: z.string().max(HTTP_BAD_REQUEST_STATUS).optional(),
      images: z.string().array().max(IMAGES_Z_STRING_ARRAY_MAX_20),
      price: z.coerce.number().int().min(1).max(MAX_TOMAN),
      discount: z.coerce.number().int().min(0).max(MAX_TOMAN),
      stock: z.coerce
         .number()
         .int()
         .min(0)
         .max(STOCK_Z_COERCE_NUMBER_INT_1000000),
      categoryIds: z
         .array(z.string().min(1))
         .min(1)
         .max(IMAGES_Z_STRING_ARRAY_MAX_20),
      brandId: z.string().min(1),
      isFeatured: z.boolean().default(false).optional(),
      isFastDelivery: z.boolean().default(false).optional(),
      isPhysical: z.boolean().default(true).optional(),
      /* Specs & variants — all optional: a product without attributes or
         variants is perfectly valid, the step just has nothing to show. */
      attributes: z
         .array(
            z.object({
               definitionId: z.string().min(1),
               text: z.string().max(TEXT_Z_STRING_MAX_OPTIONA_2000).optional(),
               number: z.number().optional(),
               boolean: z.boolean().optional(),
               date: z.string().max(DATE_Z_STRING_MAX_OPTIONA_40).optional(),
               optionIds: z.array(z.string().min(1)).optional(),
            })
         )
         .optional(),
      options: z
         .array(
            z.object({
               id: z.string().optional(),
               title: z.string(),
               values: z.array(
                  z.object({
                     id: z.string().optional(),
                     value: z.string(),
                     colorCode: z.string().optional(),
                  })
               ),
            })
         )
         .optional(),
      variants: z
         .array(
            z.object({
               id: z.string().nullish(),
               values: z.array(z.string()),
               sku: z.string().nullish(),
               price: z.number().nullish(),
               discount: z.number().nullish(),
               stock: z.number().optional(),
               isAvailable: z.boolean().optional(),
               /* Optional gallery image for this combination. */
               image: z.string().nullish(),
            })
         )
         .optional(),
   })
   .refine(validPackagedWeight, {
      message: runtimeT('messageLine87'),
      path: [PACKAGED_WEIGHT_GRAMS],
   })
   .refine((value) => value.discount <= value.price, {
      message: DISCOUNT_EXCEEDS_PRICE,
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
            .split(COMMA_SEPARATOR)
            .map((part) => part.trim())
            .filter(Boolean)
      ),
   ]
}
