import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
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
import {
   FETCH_CACHE_NO_STORE,
   RESPONSE_CACHE_NO_STORE,
} from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const ROOT_PATH_2 = '/' as const
const IMAGE = 'image' as const

const LIMIT_512 = 512
const MEDIA = 'media' as const
const WRITE = 'write' as const
const ADMIN_MEDIA_REGISTER_2 = 'admin-media-register' as const
const INVALID_MEDIA_UPLOAD_2 = 'INVALID_MEDIA_UPLOAD' as const
const MEDIA_SOURCE_NOT_CONFIGURED_2 = 'MEDIA_SOURCE_NOT_CONFIGURED' as const
const PARENT_SEGMENT = '..' as const
const ROOT_PATH = '/' as const
const BASE64 = 'base64' as const
const LIMIT_8000 = 8000
const HTTP_NOT_FOUND_STATUS = 404
const MEDIA_UPLOAD_NOT_FOUND_2 = 'MEDIA_UPLOAD_NOT_FOUND' as const
const CLOUDINARY_LOOKUP_FAILED_2 = 'CLOUDINARY_LOOKUP_FAILED' as const
const CLOUDINARY = 'Cloudinary' as const
const ADMIN_MEDIA_REGISTER_3 = '[ADMIN_MEDIA_REGISTER]' as const
const MEDIA_UPLOAD_REGISTRATION_FAILED_2 =
   'MEDIA_UPLOAD_REGISTRATION_FAILED' as const

const resultSchema = z.object({
   public_id: z.string().min(1).max(LIMIT_512),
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

async function POSTImpl(request: Request) {
   const actor = await requirePermission(request, MEDIA, WRITE)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey(ADMIN_MEDIA_REGISTER_2, clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const parsed = resultSchema.safeParse(await request.json().catch(() => null))
   if (!parsed.success) {
      return NextResponse.json(
         { message: INVALID_MEDIA_UPLOAD_2 },
         { status: 400 }
      )
   }

   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const apiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
   if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json(
         { message: MEDIA_SOURCE_NOT_CONFIGURED_2 },
         { status: 503 }
      )
   }

   const { public_id: publicId, version, signature } = parsed.data
   const formatUploadFolder = `${UPLOAD_FOLDER}/` as const
   if (
      !publicId.startsWith(formatUploadFolder) ||
      publicId.includes(PARENT_SEGMENT) ||
      !verifyCloudinaryUploadSignature(publicId, version, signature, apiSecret)
   ) {
      return NextResponse.json(
         { message: INVALID_MEDIA_UPLOAD_2 },
         { status: 400 }
      )
   }

   try {
      const resourcePath = publicId
         .split(ROOT_PATH)
         .map((segment) => encodeURIComponent(segment))
         .join(ROOT_PATH)
      const formatApiKeyApiSecret = () => {
         const formatted = `${apiKey}:${apiSecret}` as const
         return formatted
      }
      const authorization = Buffer.from(formatApiKeyApiSecret()).toString(
         BASE64
      )
      const formatHttpsApiCloudinaryComV1_1CloudNameResourc = () => {
         const formatted =
            `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload/${resourcePath}` as const
         return formatted
      }
      const formatBasicAuthorization = () => {
         const formatted = `Basic ${authorization}` as const
         return formatted
      }
      const response = await fetch(
         formatHttpsApiCloudinaryComV1_1CloudNameResourc(),
         {
            headers: { Authorization: formatBasicAuthorization() },
            cache: FETCH_CACHE_NO_STORE,
            signal: AbortSignal.timeout(LIMIT_8000),
         }
      )
      if (response.status === HTTP_NOT_FOUND_STATUS) {
         return NextResponse.json(
            { message: MEDIA_UPLOAD_NOT_FOUND_2 },
            { status: 400 }
         )
      }
      if (!response.ok) throw new Error(CLOUDINARY_LOOKUP_FAILED_2)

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
            { message: INVALID_MEDIA_UPLOAD_2 },
            { status: 400 }
         )
      }

      const formatPublicIdSplitAt_1ImageFormat = () => {
         const formatted =
            `${publicId.split(ROOT_PATH_2).at(-1) ?? IMAGE}.${format}` as const
         return formatted
      }
      const asset = await saveMediaAsset(
         {
            provider: CLOUDINARY,
            url,
            pathname: publicId,
            name: formatPublicIdSplitAt_1ImageFormat(),
            mime,
            bytes,
            width: typeof resource.width === 'number' ? resource.width : null,
            height:
               typeof resource.height === 'number' ? resource.height : null,
            createdAt,
            uploadedBy: actor.id,
         },
         actor.id,
         actor.roles
      )
      return NextResponse.json(asset, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error(ADMIN_MEDIA_REGISTER_3, error)
      return NextResponse.json(
         { message: MEDIA_UPLOAD_REGISTRATION_FAILED_2 },
         { status: 502 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
