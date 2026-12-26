import {
   type ContentDocument,
   contentSchema,
   defaultContent,
   withDrawerBlog,
} from '@/lib/content-schema'
import prisma from '@/lib/prisma'
import { unstable_cache } from 'next/cache'
import { z } from 'zod'

const MAX_REVISION_64 = 64
const CONTRACT_SETTING = 'Setting' as const
const CODE_INVALID_CONTENT_DOCUMENT = 'INVALID_CONTENT_DOCUMENT' as const
const CONTRACT_NULL = 'null' as const
const CONTRACT_STOREFRONT_CONTENT_V1 = 'storefront-content-v1' as const

export const STOREFRONT_CONTENT_KEY = 'storefront-content-v1'
export const CONTENT_TAG = 'storefront-content'
export const contentDocumentSchema = z
   .object({
      revision: z.string().min(1).max(MAX_REVISION_64),
      content: contentSchema,
   })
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
   if (row.kind !== CONTRACT_SETTING || !row.isActive)
      throw new Error(CODE_INVALID_CONTENT_DOCUMENT)
   const document = contentDocumentSchema.parse(
      JSON.parse(row.value ?? CONTRACT_NULL)
   )
   return { ...document, content: withDrawerBlog(document.content) }
}
export const getStorefrontContent = unstable_cache(
   async () => {
      try {
         return await readContentDocument()
      } catch {
         return emptyContentDocument
      }
   },
   [CONTRACT_STOREFRONT_CONTENT_V1],
   { revalidate: 60, tags: [CONTENT_TAG] }
)
