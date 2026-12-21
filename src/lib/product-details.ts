import { isSafeVideoUrl } from '@/lib/video-media'
import { z } from 'zod'

const MAX_VIDEO_URL_LENGTH = 2048
const CODE_UNSAFE_VIDEO_URL = 'UNSAFE_VIDEO_URL' as const
const MAX_WEIGHT_GRAMS_1000000 = 1_000_000
const MAX_PREPARATION_DAYS_365 = 365

export const productDetailFields = {
   videoUrl: z
      .string()
      .trim()
      .max(MAX_VIDEO_URL_LENGTH)
      .refine(isSafeVideoUrl, CODE_UNSAFE_VIDEO_URL)
      .nullable()
      .optional(),
   weightGrams: z
      .number()
      .int()
      .min(1)
      .max(MAX_WEIGHT_GRAMS_1000000)
      .nullable()
      .optional(),
   packagedWeightGrams: z
      .number()
      .int()
      .min(1)
      .max(MAX_WEIGHT_GRAMS_1000000)
      .nullable()
      .optional(),
   preparationDays: z
      .number()
      .int()
      .min(0)
      .max(MAX_PREPARATION_DAYS_365)
      .nullable()
      .optional(),
}

export function validPackagedWeight(value: {
   weightGrams?: number | null
   packagedWeightGrams?: number | null
}) {
   return (
      value.weightGrams == null ||
      value.packagedWeightGrams == null ||
      value.packagedWeightGrams >= value.weightGrams
   )
}
