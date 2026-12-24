import { cities } from '@/lib/geography'
import { z } from 'zod'

const POST = 'Post' as const
const TIPAX = 'Tipax' as const
const CHAPAR = 'Chapar' as const
const UNKNOWN_CITY_2 = 'UNKNOWN_CITY' as const
const PERCENT_SCALE = 100
const TRIPLE_COUNT = 3
const HTTP_INTERNAL_ERROR_STATUS = 500
const LIMIT_2000 = 2000
const CITY_ID = 'cityId' as const
const CODE = 'code' as const
const CUSTOM = 'custom' as const
const MAPPINGS = 'mappings' as const

export const carrierMappingSchema = z
   .object({
      version: z.literal(1),
      carrierCode: z.enum([POST, TIPAX, CHAPAR]),
      mappings: z
         .array(
            z
               .object({
                  cityId: z
                     .string()
                     .refine(
                        (id) => cities.some((city) => city.id === id),
                        UNKNOWN_CITY_2
                     ),
                  code: z
                     .string()
                     .trim()
                     .min(1)
                     .max(PERCENT_SCALE)
                     .regex(/^[\p{L}\p{N}_-]+$/u),
                  source: z
                     .string()
                     .trim()
                     .min(TRIPLE_COUNT)
                     .max(HTTP_INTERNAL_ERROR_STATUS),
               })
               .strict()
         )
         .max(LIMIT_2000),
   })
   .strict()
   .superRefine((value, ctx) => {
      for (const key of [CITY_ID, CODE] as const) {
         const values = value.mappings.map((row) => row[key])
         const formatDuplicateKey = () => {
            const formatted = `DUPLICATE_${key}` as const
            return formatted
         }
         if (new Set(values).size !== values.length)
            ctx.addIssue({
               code: CUSTOM,
               path: [MAPPINGS],
               message: formatDuplicateKey(),
            })
      }
   })
