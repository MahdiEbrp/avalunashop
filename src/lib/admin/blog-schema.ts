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
const FIELD_IMAGE = 'image' as const
const FIELD_DESCRIPTION = 'description' as const
const FIELD_CONTENT = 'content' as const
const ISSUE_CUSTOM = 'custom' as const
const REQUIRED_TO_PUBLISH = 'required to publish' as const

const slugSegment = /^[\p{L}\p{N}]+$/u
const slugSchema = z
   .string()
   .trim()
   .min(1)
   .max(MAX_META_DESCRIPTION_LENGTH)
   .refine((slug) =>
      slug.split(SLUG_SEPARATOR).every((segment) => slugSegment.test(segment))
   )

/* Cover, excerpt and body are publish requirements, not draft ones:
   a draft is saveable with only a title and an author, so empty values
   normalize to null and the publish gate below rejects publishing
   without them. */
const optionalCoverSchema = z
   .union([mediaUrlSchema, z.literal(''), z.null()])
   .transform((value) => value || null)
const optionalTextSchema = (max: number) =>
   z
      .union([z.string().trim().max(max), z.null()])
      .transform((value) => value || null)

export interface BlogPublishFields {
   image?: string | null
   description?: string | null
   content?: string | null
}

/** Fields a published post must have; empty for a complete post. */
export function blogPublishViolations(
   fields: BlogPublishFields
): ('image' | 'description' | 'content')[] {
   const violations: ('image' | 'description' | 'content')[] = []
   if (!fields.image) violations.push(FIELD_IMAGE)
   if (!fields.description) violations.push(FIELD_DESCRIPTION)
   if (!fields.content) violations.push(FIELD_CONTENT)
   return violations
}

const blogFieldsSchema = z.object({
   slug: slugSchema,
   title: z.string().trim().min(1).max(MAX_TITLE_200),
   image: optionalCoverSchema,
   description: optionalTextSchema(MAX_DESCRIPTION_500),
   content: optionalTextSchema(MAX_CONTENT_100000),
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

export const blogInputSchema = blogFieldsSchema
   .strict()
   .superRefine((value, context) => {
      if (!value.isPublished) return
      for (const field of blogPublishViolations(value))
         context.addIssue({
            code: ISSUE_CUSTOM,
            path: [field],
            message: REQUIRED_TO_PUBLISH,
         })
   })

export const blogPatchSchema = blogFieldsSchema
   .partial()
   .strict()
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
