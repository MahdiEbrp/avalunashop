import { recordAudit } from '@/lib/audit'
import { findMediaUsageForAssets } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const folderSchema = z.enum([
   'product',
   'brand',
   'category',
   'banner',
   'blog',
   'content',
   'other',
])
const bodySchema = z.discriminatedUnion('action', [
   z.object({
      action: z.literal('move'),
      ids: z.array(z.string().min(1)).min(1).max(50),
      folder: folderSchema,
   }),
   z.object({
      action: z.literal('delete'),
      ids: z.array(z.string().min(1)).min(1).max(50),
   }),
])

export async function POST(request: Request) {
   const body = await request.json().catch(() => null)
   const parsed = bodySchema.safeParse(body)
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_BULK_REQUEST' },
         { status: 400 }
      )
   }
   const actor = await requirePermission(
      request,
      'media',
      parsed.data.action === 'delete' ? 'delete' : 'write'
   )
   if (!actor) return forbidden()

   const ids = [...new Set(parsed.data.ids)]
   try {
      const assets = await prisma.mediaAsset.findMany({
         where: { id: { in: ids }, deletedAt: null },
      })
      if (assets.length !== ids.length) {
         return NextResponse.json(
            { message: 'MEDIA_NOT_FOUND' },
            { status: 404 }
         )
      }

      if (parsed.data.action === 'delete') {
         const usageById = await findMediaUsageForAssets(assets)
         const inUse = assets.flatMap((asset) => {
            const usage = usageById.get(asset.id) ?? []
            return usage.length > 0 ? [{ id: asset.id, usage }] : []
         })
         if (inUse.length > 0) {
            return NextResponse.json(
               { message: 'MEDIA_IN_USE', assets: inUse },
               { status: 409 }
            )
         }
      }

      const timestamp = new Date()
      await prisma.$transaction(async (tx) => {
         for (const asset of assets) {
            if (parsed.data.action === 'move') {
               await tx.mediaAsset.update({
                  where: { id: asset.id },
                  data: { folder: parsed.data.folder },
               })
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole: 'admin',
                  action: 'MEDIA_UPDATE',
                  entityType: 'MediaAsset',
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
                  actorRole: 'admin',
                  action: 'MEDIA_DELETE',
                  entityType: 'MediaAsset',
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
      console.error('[ADMIN_MEDIA_BULK]', error)
      return NextResponse.json(
         { message: 'MEDIA_BULK_FAILED' },
         { status: 500 }
      )
   }
}
