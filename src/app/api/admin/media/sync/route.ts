import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { saveMediaAsset } from '@/lib/media-assets'
import { listProviderMedia } from '@/lib/media-provider'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const CONTRACT_BLOB = 'Blob' as const
const CONTRACT_CLOUDINARY = 'Cloudinary' as const
const MAX_CURSOR_2048 = 2048
const CONTRACT_MEDIA = 'media' as const
const WRITE_ACCESS = 'write' as const
const CONTRACT_ADMIN_MEDIA_SYNC = 'admin-media-sync' as const
const CODE_INVALID_MEDIA_SYNC_REQUEST = 'INVALID_MEDIA_SYNC_REQUEST' as const
const CODE_MEDIA_SOURCE_NOT_CONFIGURED = 'MEDIA_SOURCE_NOT_CONFIGURED' as const
const HTTP_STATUS_503 = 503
const STATUS_THRESHOLD_502 = 502
const CODE_ADMIN_MEDIA_SYNC = '[ADMIN_MEDIA_SYNC]' as const
const CODE_MEDIA_SYNC_UNAVAILABLE = 'MEDIA_SYNC_UNAVAILABLE' as const

const bodySchema = z.object({
   provider: z.enum([CONTRACT_BLOB, CONTRACT_CLOUDINARY]),
   cursor: z.string().min(1).max(MAX_CURSOR_2048).optional(),
})

/** Import one bounded provider page. Repeating the same cursor is idempotent. */
async function POSTImpl(request: Request) {
   const actor = await requirePermission(request, CONTRACT_MEDIA, WRITE_ACCESS)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey(CONTRACT_ADMIN_MEDIA_SYNC, clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const parsed = bodySchema.safeParse(await request.json().catch(() => null))
   if (!parsed.success) {
      return NextResponse.json(
         { message: CODE_INVALID_MEDIA_SYNC_REQUEST },
         { status: 400 }
      )
   }

   try {
      const provider = parsed.data.provider
      const page = await listProviderMedia(provider, parsed.data.cursor)
      let imported = 0
      for (const asset of page.assets) {
         await saveMediaAsset(
            { ...asset, uploadedBy: actor.id },
            actor.id,
            actor.roles
         )
         imported += 1
      }
      return NextResponse.json(
         { provider, imported, nextCursor: page.nextCursor },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      const code = error instanceof Error ? error.message : ''
      const status =
         code === CODE_MEDIA_SOURCE_NOT_CONFIGURED
            ? HTTP_STATUS_503
            : STATUS_THRESHOLD_502
      console.error(CODE_ADMIN_MEDIA_SYNC, error)
      return NextResponse.json(
         {
            message:
               status === HTTP_STATUS_503 ? code : CODE_MEDIA_SYNC_UNAVAILABLE,
         },
         { status }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
