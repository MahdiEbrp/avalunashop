import { mediaUrlSchema } from '@/lib/media-url'
import { z } from 'zod'

const MAX_META_DESCRIPTION_LENGTH = 160
const SLUG_SEPARATOR = '-' as const
const MAX_TITLE_200 = 200
const MAX_DESCRIPTION_500 = 500
const MAX_CONTENT_100000 = 100_000
const MAX_CATEGORIES_80 = 80
const MAX_CATEGORIES_20 = 20
const MAX_KEYWORDS_30 = 30
const MAX_AUTHOR_ID_100 = 100
const CONTRACT_DRAFT = 'draft' as const
const CONTRACT_SCHEDULED = 'scheduled' as const
const CONTRACT_PUBLISHED = 'published' as const

const slugSegment = /^[\p{L}\p{N}]+$/u
const slugSchema = z
   .string()
   .trim()
   .min(1)
   .max(MAX_META_DESCRIPTION_LENGTH)
   .refine((slug) =>
      slug.split(SLUG_SEPARATOR).every((segment) => slugSegment.test(segment))
   )

export const blogInputSchema = z
   .object({
      slug: slugSchema,
      title: z.string().trim().min(1).max(MAX_TITLE_200),
      image: mediaUrlSchema,
      description: z.string().trim().min(1).max(MAX_DESCRIPTION_500),
      content: z.string().trim().min(1).max(MAX_CONTENT_100000),
      categories: z
         .array(z.string().trim().min(1).max(MAX_CATEGORIES_80))
         .max(MAX_CATEGORIES_20),
      keywords: z
         .array(z.string().trim().min(1).max(MAX_CATEGORIES_80))
         .max(MAX_KEYWORDS_30),
      authorId: z.string().trim().min(1).max(MAX_AUTHOR_ID_100),
      isPublished: z.boolean(),
      publishedAt: z.iso.datetime().nullable(),
   })
   .strict()

export const blogPatchSchema = blogInputSchema
   .partial()
   .refine((value) => Object.keys(value).length > 0)

export type BlogInput = z.infer<typeof blogInputSchema>
export type BlogPatch = z.infer<typeof blogPatchSchema>

// Creation needs all required fields; PATCH deliberately accepts only a subset.
// Keep the two contracts distinct instead of widening create data to BlogPatch.
export function toBlogWriteData(
   input: BlogInput
): Omit<BlogInput, 'publishedAt'> & { publishedAt: Date | null }
export function toBlogWriteData(
   input: BlogPatch
): Omit<BlogPatch, 'publishedAt'> & { publishedAt?: Date | null }
export function toBlogWriteData(input: BlogInput | BlogPatch) {
   const { publishedAt, ...data } = input
   if (publishedAt === undefined) return data
   return {
      ...data,
      publishedAt: publishedAt === null ? null : new Date(publishedAt),
   }
}

export function blogPublicationLabel(
   isPublished: boolean,
   publishedAt: Date | null,
   now = new Date()
): 'draft' | 'scheduled' | 'published' {
   if (!isPublished) return CONTRACT_DRAFT
   if (publishedAt && publishedAt.getTime() > now.getTime())
      return CONTRACT_SCHEDULED
   return CONTRACT_PUBLISHED
}
