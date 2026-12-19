import { recordAudit } from '@/lib/audit'
import { deleteProviderMedia } from '@/lib/media-provider'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const PURGE_BATCH = 25
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000
const querySchema = z.object({ cursor: z.string().min(1).max(128).optional() })

/** Permanently remove only soft-deleted assets past the complete 30-day window. */
export async function POST(request: Request) {
   const actor = await requirePermission(request, 'media', 'delete')
   if (!actor) return forbidden()

   const parsed = querySchema.safeParse(await request.json().catch(() => ({})))
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_PURGE_REQUEST' },
         { status: 400 }
      )
   }

   const cutoff = new Date(Date.now() - RETENTION_MS)
   try {
      const candidates = await prisma.mediaAsset.findMany({
         where: {
            deletedAt: { lte: cutoff },
            ...(parsed.data.cursor ? { id: { gt: parsed.data.cursor } } : {}),
         },
         orderBy: { id: 'asc' },
         take: PURGE_BATCH + 1,
      })
      const hasMore = candidates.length > PURGE_BATCH
      const batch = candidates.slice(0, PURGE_BATCH)
      let purged = 0
      for (const asset of batch) {
         try {
            await deleteProviderMedia(
               asset.provider === 'Blob' ? 'Blob' : 'Cloudinary',
               asset.pathname,
               asset.url
            )
            await prisma.$transaction(async (tx) => {
               await tx.mediaAsset.delete({ where: { id: asset.id } })
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole: 'admin',
                  action: 'MEDIA_PURGE',
                  entityType: 'MediaAsset',
                  entityId: asset.id,
                  changes: {
                     providerObject: { from: 'present', to: 'purged' },
                  },
               })
            })
            purged += 1
         } catch (error) {
            console.error('[ADMIN_MEDIA_PURGE_ITEM]', { id: asset.id, error })
         }
      }
      return NextResponse.json({
         purged,
         failed: batch.length - purged,
         nextCursor: hasMore ? (batch.at(-1)?.id ?? null) : null,
         eligibleBefore: cutoff.toISOString(),
      })
   } catch (error) {
      console.error('[ADMIN_MEDIA_PURGE]', error)
      return NextResponse.json(
         { message: 'MEDIA_PURGE_FAILED' },
         { status: 500 }
      )
   }
}
