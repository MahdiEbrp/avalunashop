import { recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { deleteProviderMedia } from '@/lib/media-provider'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const RETENTION_DAYS = 30
const HOURS_PER_DAY = 24
const MINUTES_OR_SECONDS_PER_UNIT = 60
const MILLISECONDS_PER_SECOND = 1000
const MAX_CURSOR_128 = 128
const CONTRACT_MEDIA = 'media' as const
const CONTRACT_DELETE = 'delete' as const
const CODE_INVALID_PURGE_REQUEST = 'INVALID_PURGE_REQUEST' as const
const SORT_ASCENDING = 'asc' as const
const CONTRACT_BLOB = 'Blob' as const
const CONTRACT_CLOUDINARY = 'Cloudinary' as const
const ADMIN_ROLE = 'admin' as const
const CODE_MEDIA_PURGE = 'MEDIA_PURGE' as const
const CONTRACT_MEDIAASSET = 'MediaAsset' as const
const CONTRACT_PRESENT = 'present' as const
const CONTRACT_PURGED = 'purged' as const
const CODE_ADMIN_MEDIA_PURGE_ITEM = '[ADMIN_MEDIA_PURGE_ITEM]' as const
const CODE_ADMIN_MEDIA_PURGE = '[ADMIN_MEDIA_PURGE]' as const
const CODE_MEDIA_PURGE_FAILED = 'MEDIA_PURGE_FAILED' as const

const PURGE_BATCH = 25
const RETENTION_MS =
   RETENTION_DAYS *
   HOURS_PER_DAY *
   MINUTES_OR_SECONDS_PER_UNIT *
   MINUTES_OR_SECONDS_PER_UNIT *
   MILLISECONDS_PER_SECOND
const querySchema = z.object({
   cursor: z.string().min(1).max(MAX_CURSOR_128).optional(),
})

/** Permanently remove only soft-deleted assets past the complete 30-day window. */
async function POSTImpl(request: Request) {
   const actor = await requirePermission(
      request,
      CONTRACT_MEDIA,
      CONTRACT_DELETE
   )
   if (!actor) return forbidden()

   const parsed = querySchema.safeParse(await request.json().catch(() => ({})))
   if (!parsed.success) {
      return NextResponse.json(
         { message: CODE_INVALID_PURGE_REQUEST },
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
         orderBy: { id: SORT_ASCENDING },
         take: PURGE_BATCH + 1,
      })
      const hasMore = candidates.length > PURGE_BATCH
      const batch = candidates.slice(0, PURGE_BATCH)
      let purged = 0
      for (const asset of batch) {
         try {
            await deleteProviderMedia(
               asset.provider === CONTRACT_BLOB
                  ? CONTRACT_BLOB
                  : CONTRACT_CLOUDINARY,
               asset.pathname,
               asset.url
            )
            await prisma.$transaction(async (tx) => {
               await tx.mediaAsset.delete({ where: { id: asset.id } })
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole: ADMIN_ROLE,
                  action: CODE_MEDIA_PURGE,
                  entityType: CONTRACT_MEDIAASSET,
                  entityId: asset.id,
                  changes: {
                     providerObject: {
                        from: CONTRACT_PRESENT,
                        to: CONTRACT_PURGED,
                     },
                  },
               })
            })
            purged += 1
         } catch (error) {
            console.error(CODE_ADMIN_MEDIA_PURGE_ITEM, { id: asset.id, error })
         }
      }
      return NextResponse.json({
         purged,
         failed: batch.length - purged,
         nextCursor: hasMore ? (batch.at(-1)?.id ?? null) : null,
         eligibleBefore: cutoff.toISOString(),
      })
   } catch (error) {
      console.error(CODE_ADMIN_MEDIA_PURGE, error)
      return NextResponse.json(
         { message: CODE_MEDIA_PURGE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
