import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { contentSchema } from '@/lib/content-schema'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor, forbidden } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import {
   CONTENT_TAG,
   STOREFRONT_CONTENT_KEY,
   readContentDocument,
} from '@/lib/storefront-content'
import { versionPageCopy } from '@/lib/version-page-copy'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { revalidatePath, revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const OBJECT_REVISION_Z_STRING__64 = 64
const CONTENT_READ_FAILED_2 = 'CONTENT_READ_FAILED' as const
const UNKNOWN_CATEGORY_2 = 'UNKNOWN_CATEGORY' as const
const NULL = 'null' as const
const INITIAL = 'initial' as const
const CONTENT_CONFLICT_2 = 'CONTENT_CONFLICT' as const
const CONTENT_UPDATE_2 = 'CONTENT_UPDATE' as const
const APP_SETTING = 'AppSetting' as const
const ROOT_PATH = '/' as const
const LAYOUT = 'layout' as const
const INVALID_CONTENT_2 = 'INVALID_CONTENT' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const CONTENT_SAVE_FAILED_2 = 'CONTENT_SAVE_FAILED' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_settings_content_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const inputSchema = z
   .object({
      revision: z.string().min(1).max(OBJECT_REVISION_Z_STRING__64),
      content: contentSchema,
   })
   .strict()

export async function GET(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()
   try {
      return NextResponse.json(await readContentDocument(), {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch {
      return NextResponse.json(
         { message: CONTENT_READ_FAILED_2 },
         { status: 500 }
      )
   }
}
async function PUTImpl(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()
   try {
      const input = inputSchema.parse(await req.json())
      const categoryIds = Object.keys(input.content.categoryIcons)
      if (
         categoryIds.length > 0 &&
         (await prisma.category.count({
            where: { id: { in: categoryIds } },
         })) !== categoryIds.length
      )
         return NextResponse.json(
            { message: UNKNOWN_CATEGORY_2 },
            { status: 400 }
         )
      const previousDocument = await readContentDocument()
      const { content, changedPageIds } = versionPageCopy(
         input.content,
         previousDocument.content
      )
      const document = {
         revision: crypto.randomUUID(),
         content,
      }
      await prisma.$transaction(async (tx) => {
         const previous = await tx.appSetting.findUnique({
            where: { key: STOREFRONT_CONTENT_KEY },
         })
         const revision = previous
            ? z
                 .object({ revision: z.string() })
                 .parse(JSON.parse(previous.value ?? NULL)).revision
            : INITIAL
         if (revision !== input.revision) throw new Error(CONTENT_CONFLICT_2)
         const data = {
            value: JSON.stringify(document),
            kind: 'Setting' as const,
            group: 'storefront',
            label: runtimeT('labelLine74'),
            isActive: true,
            isSystem: true,
            valueUpdatedAt: new Date(),
            updatedBy: actor.id,
         }
         if (previous) {
            const updated = await tx.appSetting.updateMany({
               where: { key: STOREFRONT_CONTENT_KEY, value: previous.value },
               data,
            })
            if (updated.count !== 1) throw new Error(CONTENT_CONFLICT_2)
         } else
            await tx.appSetting.create({
               data: { key: STOREFRONT_CONTENT_KEY, ...data },
            })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: CONTENT_UPDATE_2,
            entityType: APP_SETTING,
            entityId: STOREFRONT_CONTENT_KEY,
            metadata: {
               previousRevision: revision,
               revision: document.revision,
               changedPageIds,
            },
         })
      })
      revalidateTag(CONTENT_TAG, { expire: 0 })
      revalidatePath(ROOT_PATH, LAYOUT)
      return NextResponse.json(document, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      if (error instanceof z.ZodError || error instanceof SyntaxError)
         return NextResponse.json(
            { message: INVALID_CONTENT_2 },
            { status: 400 }
         )
      if (
         (error instanceof Error && error.message === CONTENT_CONFLICT_2) ||
         (typeof error === 'object' &&
            error !== null &&
            CODE in error &&
            error.code === P2002_2)
      )
         return NextResponse.json(
            { message: CONTENT_CONFLICT_2 },
            { status: 409 }
         )
      return NextResponse.json(
         { message: CONTENT_SAVE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const PUT = withBrowserMutationReceipt(PUTImpl)
