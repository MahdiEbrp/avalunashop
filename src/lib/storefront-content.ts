import {
   type ContentDocument,
   contentSchema,
   defaultContent,
} from '@/lib/content-schema'
import prisma from '@/lib/prisma'
import { unstable_cache } from 'next/cache'
import { z } from 'zod'

export const STOREFRONT_CONTENT_KEY = 'storefront-content-v1'
export const CONTENT_TAG = 'storefront-content'
export const contentDocumentSchema = z
   .object({ revision: z.string().min(1).max(64), content: contentSchema })
   .strict()
export const emptyContentDocument: ContentDocument = {
   revision: 'initial',
   content: defaultContent,
}
export async function readContentDocument(): Promise<ContentDocument> {
   const row = await prisma.appSetting.findUnique({
      where: { key: STOREFRONT_CONTENT_KEY },
      select: { value: true, kind: true, isActive: true },
   })
   if (!row) return emptyContentDocument
   if (row.kind !== 'Setting' || !row.isActive)
      throw new Error('INVALID_CONTENT_DOCUMENT')
   return contentDocumentSchema.parse(JSON.parse(row.value ?? 'null'))
}
export const getStorefrontContent = unstable_cache(
   async () => {
      try {
         return await readContentDocument()
      } catch {
         return emptyContentDocument
      }
   },
   ['storefront-content-v1'],
   { revalidate: 60, tags: [CONTENT_TAG] }
)
