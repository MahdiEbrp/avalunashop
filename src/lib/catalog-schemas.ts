import { ATTRIBUTE_TYPES } from '@/lib/attributes'
import { mediaUrlSchema } from '@/lib/media-url'
import { MAX_TOMAN } from '@/lib/money'
import {
   MAX_OPTION_VALUES,
   MAX_VARIANTS_PER_PRODUCT,
   MAX_VARIANT_OPTIONS,
} from '@/lib/variants'
import * as z from 'zod'

const PERCENT_SCALE = 100
const PAIR_COUNT = 2
const LIMIT_30 = 30
const LIMIT_20 = 20
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const MILLISECONDS_PER_SECOND = 1000
const LIMIT_2000 = 2000
const LIMIT_40 = 40
const LIMIT_60 = 60
const LIMIT_1000000 = 1_000_000
const DRAFT_2 = 'DRAFT' as const
const PUBLISHED_2 = 'PUBLISHED' as const
const ARCHIVED_2 = 'ARCHIVED' as const

/**
 * Zod schemas shared by the admin catalog APIs and (client-side) the product
 * wizard, so the browser preview and the server validation can never drift
 * apart. Pure validation only — no database access here.
 */

/* ------------------------------------------------------------------ *
 * Attribute definitions & options
 * ------------------------------------------------------------------ */

export const attributeOptionInputSchema = z.object({
   id: z.string().min(1).nullish(),
   label: z.string().trim().min(1).max(PERCENT_SCALE),
   value: z.string().trim().min(1).max(PERCENT_SCALE),
   colorCode: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullish(),
})

export const attributeDefinitionCreateSchema = z.object({
   name: z.string().trim().min(PAIR_COUNT).max(PERCENT_SCALE),
   /** Optional: derived from the name when missing. */
   key: z
      .string()
      .trim()
      .regex(/^[a-z0-9_]{2,60}$/)
      .nullish(),
   type: z.enum(ATTRIBUTE_TYPES),
   /** Display unit for NUMBER attributes (گیگابایت, کیلوگرم, …). */
   unit: z.string().trim().min(1).max(LIMIT_30).nullish(),
   isFilterable: z.boolean().optional(),
   isRequired: z.boolean().optional(),
   showOnProductPage: z.boolean().optional(),
   /** The «مشخصات فنی» section; `null` leaves the attribute ungrouped. */
   groupId: z.string().min(1).nullish(),
   /** Applies to every category — set in T4, stored from the start. */
   isGlobal: z.boolean().optional(),
   /** Categories this attribute applies to; links are created with it. */
   categoryIds: z.array(z.string().min(1)).max(LIMIT_20).optional(),
   /** Initial permitted values for SELECT/COLOR types. */
   options: z
      .array(attributeOptionInputSchema)
      .max(MAX_OPTION_VALUES)
      .optional(),
})

export const attributeDefinitionPatchSchema = attributeDefinitionCreateSchema
   .partial()
   .omit({ key: true })
   .extend({
      name: z.string().trim().min(PAIR_COUNT).max(PERCENT_SCALE).optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

export const categoryAttributeLinkSchema = z.object({
   attributeId: z.string().min(1),
   isRequired: z.boolean().optional(),
   sortOrder: z.number().int().min(0).max(MILLISECONDS_PER_SECOND).optional(),
})

/* ------------------------------------------------------------------ *
 * Product attribute values
 * ------------------------------------------------------------------ */

export const attributeValueDraftSchema = z.object({
   definitionId: z.string().min(1),
   text: z.string().max(LIMIT_2000).nullish(),
   number: z.number().nullish(),
   boolean: z.boolean().nullish(),
   /** ISO date string. */
   date: z.string().max(LIMIT_40).nullish(),
   optionIds: z.array(z.string().min(1)).max(MAX_OPTION_VALUES).nullish(),
})

export const attributeValuesSchema = z
   .array(attributeValueDraftSchema)
   .max(PERCENT_SCALE)

/* ------------------------------------------------------------------ *
 * Product options & variants
 * ------------------------------------------------------------------ */

export const productOptionInputSchema = z.object({
   id: z.string().min(1).nullish(),
   title: z.string().trim().min(1).max(LIMIT_60),
   values: z
      .array(
         z.object({
            id: z.string().min(1).nullish(),
            value: z.string().trim().min(1).max(LIMIT_60),
            colorCode: z
               .string()
               .trim()
               .regex(/^#[0-9a-fA-F]{6}$/)
               .nullish(),
         })
      )
      .min(1)
      .max(MAX_OPTION_VALUES),
})

export const productOptionsSchema = z
   .array(productOptionInputSchema)
   .max(MAX_VARIANT_OPTIONS)

export const productVariantInputSchema = z.object({
   id: z.string().min(1).nullish(),
   /**
    * One value string per option, aligned with the `options` array order.
    * The server resolves them to `ProductOptionValue` rows; an unknown value
    * is a 400, never a silent skip.
    */
   values: z.array(z.string().trim().min(1).max(LIMIT_60)).min(1),
   sku: z.string().trim().min(1).max(LIMIT_60).nullish(),
   price: z.number().int().positive().max(MAX_TOMAN).nullish(),
   discount: z.number().int().min(0).max(MAX_TOMAN).nullish(),
   stock: z.number().int().min(0).max(LIMIT_1000000).optional(),
   image: mediaUrlSchema.nullish(),
   isAvailable: z.boolean().optional(),
})

export const productVariantsSchema = z
   .array(productVariantInputSchema)
   .max(MAX_VARIANTS_PER_PRODUCT)

export const productStatusSchema = z.enum([DRAFT_2, PUBLISHED_2, ARCHIVED_2])
