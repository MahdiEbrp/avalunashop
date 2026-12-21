import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { signCloudinaryUpload } from '@/lib/cloudinary'
import { UPLOAD_FOLDER } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'

interface RouteContext {
   params: Promise<{ id: string }>
}

function relativePublicId(pathname: string): string | null {
   const prefix = `${UPLOAD_FOLDER}/`
   if (!pathname.startsWith(prefix)) return null
   const relative = pathname.slice(prefix.length)
   const segments = relative.split('/')
   if (
      !relative ||
      segments.some(
         (segment) =>
            !segment ||
            segment.includes('..') ||
            !/^[a-z0-9_.-]+$/i.test(segment)
      )
   ) {
      return null
   }
   return relative
}

export async function POST(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, 'media', 'write')
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-media-replace-sign', clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const { id } = await context.params
   try {
      const asset = await prisma.mediaAsset.findFirst({
         where: { id, provider: 'Cloudinary', deletedAt: null },
         select: { id: true, pathname: true, mime: true },
      })
      if (!asset) {
         return NextResponse.json(
            { message: 'MEDIA_NOT_FOUND' },
            { status: 404 }
         )
      }
      if (!asset.mime.startsWith('image/')) {
         return NextResponse.json(
            { message: 'MEDIA_REPLACEMENT_UNSUPPORTED' },
            { status: 400 }
         )
      }
      const publicId = relativePublicId(asset.pathname)
      if (!publicId) {
         return NextResponse.json(
            { message: 'UNSAFE_MEDIA_REFERENCE' },
            { status: 400 }
         )
      }

      const signed = signCloudinaryUpload({
         public_id: publicId,
         overwrite: 'true',
         invalidate: 'true',
      })
      return NextResponse.json(
         { ...signed, targetPublicId: asset.pathname },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error('[ADMIN_MEDIA_REPLACE_SIGN]', error)
      return NextResponse.json(
         { message: 'MEDIA_REPLACEMENT_SIGN_FAILED' },
         { status: 503 }
      )
   }
}
