import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { findMediaUsageForAssets } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const CONTRACT_PRODUCT = 'product' as const
const CONTRACT_BRAND = 'brand' as const
const CONTRACT_CATEGORY = 'category' as const
const CONTRACT_BANNER = 'banner' as const
const CONTRACT_BLOG = 'blog' as const
const CONTRACT_CONTENT = 'content' as const
const CONTRACT_OTHER = 'other' as const
const CONTRACT_ACTION = 'action' as const
const CONTRACT_MOVE = 'move' as const
const MAX_IDS_50 = 50
const CONTRACT_DELETE = 'delete' as const
const CODE_INVALID_MEDIA_BULK_REQUEST = 'INVALID_MEDIA_BULK_REQUEST' as const
const CONTRACT_MEDIA = 'media' as const
const WRITE_ACCESS = 'write' as const
const CODE_MEDIA_NOT_FOUND = 'MEDIA_NOT_FOUND' as const
const CODE_MEDIA_IN_USE = 'MEDIA_IN_USE' as const
const CODE_MEDIA_UPDATE = 'MEDIA_UPDATE' as const
const CONTRACT_MEDIAASSET = 'MediaAsset' as const
const CODE_MEDIA_DELETE = 'MEDIA_DELETE' as const
const CODE_ADMIN_MEDIA_BULK = '[ADMIN_MEDIA_BULK]' as const
const CODE_MEDIA_BULK_FAILED = 'MEDIA_BULK_FAILED' as const

const folderSchema = z.enum([
   CONTRACT_PRODUCT,
   CONTRACT_BRAND,
   CONTRACT_CATEGORY,
   CONTRACT_BANNER,
   CONTRACT_BLOG,
   CONTRACT_CONTENT,
   CONTRACT_OTHER,
])
const bodySchema = z.discriminatedUnion(CONTRACT_ACTION, [
   z.object({
      action: z.literal(CONTRACT_MOVE),
      ids: z.array(z.string().min(1)).min(1).max(MAX_IDS_50),
      folder: folderSchema,
   }),
   z.object({
      action: z.literal(CONTRACT_DELETE),
      ids: z.array(z.string().min(1)).min(1).max(MAX_IDS_50),
   }),
])

async function POSTImpl(request: Request) {
   const body = await request.json().catch(() => null)
   const parsed = bodySchema.safeParse(body)
   if (!parsed.success) {
      return NextResponse.json(
         { message: CODE_INVALID_MEDIA_BULK_REQUEST },
         { status: 400 }
      )
   }
   const actor = await requirePermission(
      request,
      CONTRACT_MEDIA,
      parsed.data.action === CONTRACT_DELETE ? CONTRACT_DELETE : WRITE_ACCESS
   )
   if (!actor) return forbidden()

   const ids = [...new Set(parsed.data.ids)]
   try {
      const assets = await prisma.mediaAsset.findMany({
         where: { id: { in: ids }, deletedAt: null },
      })
      if (assets.length !== ids.length) {
         return NextResponse.json(
            { message: CODE_MEDIA_NOT_FOUND },
            { status: 404 }
         )
      }

      if (parsed.data.action === CONTRACT_DELETE) {
         const usageById = await findMediaUsageForAssets(assets)
         const inUse = assets.flatMap((asset) => {
            const usage = usageById.get(asset.id) ?? []
            return usage.length > 0 ? [{ id: asset.id, usage }] : []
         })
         if (inUse.length > 0) {
            return NextResponse.json(
               { message: CODE_MEDIA_IN_USE, assets: inUse },
               { status: 409 }
            )
         }
      }

      const timestamp = new Date()
      await prisma.$transaction(async (tx) => {
         for (const asset of assets) {
            if (parsed.data.action === CONTRACT_MOVE) {
               await tx.mediaAsset.update({
                  where: { id: asset.id },
                  data: { folder: parsed.data.folder },
               })
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole: auditActorRole(actor.roles),
                  action: CODE_MEDIA_UPDATE,
                  entityType: CONTRACT_MEDIAASSET,
                  entityId: asset.id,
                  changes: {
                     folder: { from: asset.folder, to: parsed.data.folder },
                  },
               })
            } else {
               await tx.mediaAsset.update({
                  where: { id: asset.id },
                  data: { deletedAt: timestamp },
               })
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole: auditActorRole(actor.roles),
                  action: CODE_MEDIA_DELETE,
                  entityType: CONTRACT_MEDIAASSET,
                  entityId: asset.id,
                  changes: {
                     deletedAt: { from: null, to: timestamp.toISOString() },
                  },
               })
            }
         }
      })
      return NextResponse.json({
         updated: assets.length,
         action: parsed.data.action,
      })
   } catch (error) {
      console.error(CODE_ADMIN_MEDIA_BULK, error)
      return NextResponse.json(
         { message: CODE_MEDIA_BULK_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
