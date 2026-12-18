import { recordAudit } from '@/lib/audit'
import {
   type EditablePageId,
   type StorefrontContent,
   contentSchema,
} from '@/lib/content-schema'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor, forbidden } from '@/lib/require-permission'
import {
   CONTENT_TAG,
   STOREFRONT_CONTENT_KEY,
   readContentDocument,
} from '@/lib/storefront-content'
import { revalidatePath, revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const inputSchema = z
   .object({ revision: z.string().min(1).max(64), content: contentSchema })
   .strict()

function withoutUpdateDate<T extends { updatedAt: string | null }>({
   updatedAt: _updatedAt,
   ...value
}: T) {
   return value
}

export function versionPageCopy(
   content: StorefrontContent,
   previousContent: StorefrontContent
) {
   const pages = { ...content.pages }
   const changedPageIds: EditablePageId[] = []
   for (const pageId of Object.keys(pages) as EditablePageId[]) {
      const page = pages[pageId]
      if (!page) continue
      const previousPage = previousContent.pages[pageId]
      const changed =
         !previousPage ||
         JSON.stringify(withoutUpdateDate(page)) !==
            JSON.stringify(withoutUpdateDate(previousPage))
      if (changed) changedPageIds.push(pageId)
      pages[pageId] = {
         ...page,
         updatedAt: changed ? new Date().toISOString() : previousPage.updatedAt,
      }
   }
   return { content: { ...content, pages }, changedPageIds }
}

export async function GET(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()
   try {
      return NextResponse.json(await readContentDocument(), {
         headers: { 'Cache-Control': 'no-store' },
      })
   } catch {
      return NextResponse.json(
         { message: 'CONTENT_READ_FAILED' },
         { status: 500 }
      )
   }
}
export async function PUT(req: Request) {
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
            { message: 'UNKNOWN_CATEGORY' },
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
                 .parse(JSON.parse(previous.value ?? 'null')).revision
            : 'initial'
         if (revision !== input.revision) throw new Error('CONTENT_CONFLICT')
         const data = {
            value: JSON.stringify(document),
            kind: 'Setting' as const,
            group: 'storefront',
            label: 'محتوای عمومی فروشگاه',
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
            if (updated.count !== 1) throw new Error('CONTENT_CONFLICT')
         } else
            await tx.appSetting.create({
               data: { key: STOREFRONT_CONTENT_KEY, ...data },
            })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: 'owner',
            action: 'CONTENT_UPDATE',
            entityType: 'AppSetting',
            entityId: STOREFRONT_CONTENT_KEY,
            metadata: {
               previousRevision: revision,
               revision: document.revision,
               changedPageIds,
            },
         })
      })
      revalidateTag(CONTENT_TAG, { expire: 0 })
      revalidatePath('/', 'layout')
      return NextResponse.json(document, {
         headers: { 'Cache-Control': 'no-store' },
      })
   } catch (error) {
      if (error instanceof z.ZodError || error instanceof SyntaxError)
         return NextResponse.json(
            { message: 'INVALID_CONTENT' },
            { status: 400 }
         )
      if (
         (error instanceof Error && error.message === 'CONTENT_CONFLICT') ||
         (typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 'P2002')
      )
         return NextResponse.json(
            { message: 'CONTENT_CONFLICT' },
            { status: 409 }
         )
      return NextResponse.json(
         { message: 'CONTENT_SAVE_FAILED' },
         { status: 500 }
      )
   }
}
