import { isSafeVideoUrl } from '@/lib/video-media'
import { z } from 'zod'

export const productDetailFields = {
   videoUrl: z
      .string()
      .trim()
      .max(2048)
      .refine(isSafeVideoUrl, 'UNSAFE_VIDEO_URL')
      .nullable()
      .optional(),
   weightGrams: z.number().int().min(1).max(1_000_000).nullable().optional(),
   packagedWeightGrams: z
      .number()
      .int()
      .min(1)
      .max(1_000_000)
      .nullable()
      .optional(),
   preparationDays: z.number().int().min(0).max(365).nullable().optional(),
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
