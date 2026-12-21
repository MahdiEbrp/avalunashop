import { FETCH_CACHE_NO_STORE, RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import {
   MAX_UPLOAD_FILE_BYTES,
   verifyCloudinaryUploadSignature,
} from '@/lib/cloudinary'
import { saveMediaAsset } from '@/lib/media-assets'
import {
   ALLOWED_IMAGE_FORMATS,
   UPLOAD_FOLDER,
   isSafeMediaUrl,
} from '@/lib/media-url'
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

const resultSchema = z.object({
   public_id: z.string().min(1).max(512),
   version: z.number().int().positive(),
   signature: z.string().regex(/^[a-f0-9]{40}$/i),
})

interface CloudinaryResource {
   public_id?: unknown
   secure_url?: unknown
   format?: unknown
   bytes?: unknown
   width?: unknown
   height?: unknown
   created_at?: unknown
}

const MIME_BY_FORMAT: Record<string, string> = {
   jpg: 'image/jpeg',
   jpeg: 'image/jpeg',
   png: 'image/png',
   webp: 'image/webp',
   avif: 'image/avif',
}

export async function POST(request: Request) {
   const actor = await requirePermission(request, 'media', 'write')
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-media-register', clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const parsed = resultSchema.safeParse(await request.json().catch(() => null))
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_UPLOAD' },
         { status: 400 }
      )
   }

   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const apiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
   if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json(
         { message: 'MEDIA_SOURCE_NOT_CONFIGURED' },
         { status: 503 }
      )
   }

   const { public_id: publicId, version, signature } = parsed.data
   if (
      !publicId.startsWith(`${UPLOAD_FOLDER}/`) ||
      publicId.includes('..') ||
      !verifyCloudinaryUploadSignature(publicId, version, signature, apiSecret)
   ) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_UPLOAD' },
         { status: 400 }
      )
   }

   try {
      const resourcePath = publicId
         .split('/')
         .map((segment) => encodeURIComponent(segment))
         .join('/')
      const authorization = Buffer.from(`${apiKey}:${apiSecret}`).toString(
         'base64'
      )
      const response = await fetch(
         `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload/${resourcePath}`,
         {
            headers: { Authorization: `Basic ${authorization}` },
            cache: FETCH_CACHE_NO_STORE,
            signal: AbortSignal.timeout(8000),
         }
      )
      if (response.status === 404) {
         return NextResponse.json(
            { message: 'MEDIA_UPLOAD_NOT_FOUND' },
            { status: 400 }
         )
      }
      if (!response.ok) throw new Error('CLOUDINARY_LOOKUP_FAILED')

      const resource = (await response.json()) as CloudinaryResource
      const format =
         typeof resource.format === 'string'
            ? resource.format.toLowerCase()
            : ''
      const mime = MIME_BY_FORMAT[format]
      const url =
         typeof resource.secure_url === 'string' ? resource.secure_url : ''
      const createdAt =
         typeof resource.created_at === 'string'
            ? new Date(resource.created_at)
            : null
      const bytes = typeof resource.bytes === 'number' ? resource.bytes : -1
      if (
         resource.public_id !== publicId ||
         !mime ||
         !ALLOWED_IMAGE_FORMATS.includes(
            format as (typeof ALLOWED_IMAGE_FORMATS)[number]
         ) ||
         !isSafeMediaUrl(url) ||
         bytes < 0 ||
         bytes > MAX_UPLOAD_FILE_BYTES ||
         !createdAt ||
         Number.isNaN(createdAt.getTime())
      ) {
         return NextResponse.json(
            { message: 'INVALID_MEDIA_UPLOAD' },
            { status: 400 }
         )
      }

      const asset = await saveMediaAsset(
         {
            provider: 'Cloudinary',
            url,
            pathname: publicId,
            name: `${publicId.split('/').at(-1) ?? 'image'}.${format}`,
            mime,
            bytes,
            width: typeof resource.width === 'number' ? resource.width : null,
            height:
               typeof resource.height === 'number' ? resource.height : null,
            createdAt,
            uploadedBy: actor.id,
         },
         actor.id
      )
      return NextResponse.json(asset, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error('[ADMIN_MEDIA_REGISTER]', error)
      return NextResponse.json(
         { message: 'MEDIA_UPLOAD_REGISTRATION_FAILED' },
         { status: 502 }
      )
   }
}
