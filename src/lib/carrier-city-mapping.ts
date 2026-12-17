import { cities } from '@/lib/geography'
import { z } from 'zod'

export const carrierMappingSchema = z
   .object({
      version: z.literal(1),
      carrierCode: z.enum(['Post', 'Tipax', 'Chapar']),
      mappings: z
         .array(
            z
               .object({
                  cityId: z
                     .string()
                     .refine(
                        (id) => cities.some((city) => city.id === id),
                        'UNKNOWN_CITY'
                     ),
                  code: z
                     .string()
                     .trim()
                     .min(1)
                     .max(100)
                     .regex(/^[\p{L}\p{N}_-]+$/u),
                  source: z.string().trim().min(3).max(500),
               })
               .strict()
         )
         .max(2000),
   })
   .strict()
   .superRefine((value, ctx) => {
      for (const key of ['cityId', 'code'] as const) {
         const values = value.mappings.map((row) => row[key])
         if (new Set(values).size !== values.length)
            ctx.addIssue({
               code: 'custom',
               path: ['mappings'],
               message: `DUPLICATE_${key}`,
            })
      }
   })
