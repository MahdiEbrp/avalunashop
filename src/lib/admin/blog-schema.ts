import { mediaUrlSchema } from '@/lib/media-url'
import { z } from 'zod'

const slugSegment = /^[\p{L}\p{N}]+$/u
const slugSchema = z
   .string()
   .trim()
   .min(1)
   .max(160)
   .refine((slug) =>
      slug.split('-').every((segment) => slugSegment.test(segment))
   )

export const blogInputSchema = z
   .object({
      slug: slugSchema,
      title: z.string().trim().min(1).max(200),
      image: mediaUrlSchema,
      description: z.string().trim().min(1).max(500),
      content: z.string().trim().min(1).max(100_000),
      categories: z.array(z.string().trim().min(1).max(80)).max(20),
      keywords: z.array(z.string().trim().min(1).max(80)).max(30),
      authorId: z.string().trim().min(1).max(100),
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
   if (!isPublished) return 'draft'
   if (publishedAt && publishedAt.getTime() > now.getTime()) return 'scheduled'
   return 'published'
}
