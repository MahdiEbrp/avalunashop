import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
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
import { NextResponse } from 'next/server'
import { z } from 'zod'

const bodySchema = z.object({
   provider: z.enum(['Blob', 'Cloudinary']),
   cursor: z.string().min(1).max(2048).optional(),
})

/** Import one bounded provider page. Repeating the same cursor is idempotent. */
export async function POST(request: Request) {
   const actor = await requirePermission(request, 'media', 'write')
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-media-sync', clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const parsed = bodySchema.safeParse(await request.json().catch(() => null))
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_SYNC_REQUEST' },
         { status: 400 }
      )
   }

   try {
      const provider = parsed.data.provider
      const page = await listProviderMedia(provider, parsed.data.cursor)
      let imported = 0
      for (const asset of page.assets) {
         await saveMediaAsset({ ...asset, uploadedBy: actor.id }, actor.id)
         imported += 1
      }
      return NextResponse.json(
         { provider, imported, nextCursor: page.nextCursor },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      const code = error instanceof Error ? error.message : ''
      const status = code === 'MEDIA_SOURCE_NOT_CONFIGURED' ? 503 : 502
      console.error('[ADMIN_MEDIA_SYNC]', error)
      return NextResponse.json(
         { message: status === 503 ? code : 'MEDIA_SYNC_UNAVAILABLE' },
         { status }
      )
   }
}
