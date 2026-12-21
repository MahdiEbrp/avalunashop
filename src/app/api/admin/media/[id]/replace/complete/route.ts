import { FETCH_CACHE_NO_STORE, RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { diffFields, recordAudit } from '@/lib/audit'
import {
   MAX_UPLOAD_FILE_BYTES,
   verifyCloudinaryUploadSignature,
} from '@/lib/cloudinary'
import { replaceMediaUrlReferences } from '@/lib/media-reference-replace'
import {
   ALLOWED_IMAGE_FORMATS,
   UPLOAD_FOLDER,
   isSafeMediaUrl,
} from '@/lib/media-url'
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
import { z } from 'zod'

interface RouteContext {
   params: Promise<{ id: string }>
}

const completionSchema = z.object({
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
   version?: unknown
}

const MIME_BY_FORMAT: Record<string, string> = {
   jpg: 'image/jpeg',
   jpeg: 'image/jpeg',
   png: 'image/png',
   webp: 'image/webp',
   avif: 'image/avif',
}

export async function POST(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, 'media', 'write')
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-media-replace-complete', clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const { id } = await context.params
   const input = completionSchema.safeParse(
      await request.json().catch(() => null)
   )
   if (!input.success) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_REPLACEMENT' },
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

   try {
      const before = await prisma.mediaAsset.findFirst({
         where: { id, provider: 'Cloudinary', deletedAt: null },
      })
      if (!before) {
         return NextResponse.json(
            { message: 'MEDIA_NOT_FOUND' },
            { status: 404 }
         )
      }
      if (
         !before.pathname.startsWith(`${UPLOAD_FOLDER}/`) ||
         input.data.public_id !== before.pathname ||
         !verifyCloudinaryUploadSignature(
            input.data.public_id,
            input.data.version,
            input.data.signature,
            apiSecret
         )
      ) {
         return NextResponse.json(
            { message: 'INVALID_MEDIA_REPLACEMENT' },
            { status: 400 }
         )
      }

      const resourcePath = before.pathname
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
      if (!response.ok) throw new Error('CLOUDINARY_LOOKUP_FAILED')

      const resource = (await response.json()) as CloudinaryResource
      const format =
         typeof resource.format === 'string'
            ? resource.format.toLowerCase()
            : ''
      const mime = MIME_BY_FORMAT[format]
      const newUrl =
         typeof resource.secure_url === 'string' ? resource.secure_url : ''
      const bytes = typeof resource.bytes === 'number' ? resource.bytes : -1
      if (
         resource.public_id !== before.pathname ||
         resource.version !== input.data.version ||
         !mime ||
         !ALLOWED_IMAGE_FORMATS.includes(
            format as (typeof ALLOWED_IMAGE_FORMATS)[number]
         ) ||
         !isSafeMediaUrl(newUrl) ||
         bytes < 0 ||
         bytes > MAX_UPLOAD_FILE_BYTES
      ) {
         return NextResponse.json(
            { message: 'INVALID_MEDIA_REPLACEMENT' },
            { status: 400 }
         )
      }

      const result = await prisma.$transaction(async (tx) => {
         const current = await tx.mediaAsset.findFirst({
            where: { id, provider: 'Cloudinary', deletedAt: null },
         })
         if (current?.url !== before.url) return null

         const referenceCounts = await replaceMediaUrlReferences(
            tx,
            before.url,
            newUrl
         )
         const asset = await tx.mediaAsset.update({
            where: { id },
            data: {
               url: newUrl,
               mime,
               bytes,
               width:
                  typeof resource.width === 'number' ? resource.width : null,
               height:
                  typeof resource.height === 'number' ? resource.height : null,
            },
         })
         const changes = diffFields(
            { url: before.url, mime: before.mime, bytes: before.bytes },
            { url: asset.url, mime: asset.mime, bytes: asset.bytes }
         )
         const auditChanges: Record<string, { from: unknown; to: unknown }> = {
            referencesUpdated: { from: 0, to: referenceCounts },
         }
         if (changes) Object.assign(auditChanges, changes)
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: 'admin',
            action: 'MEDIA_REPLACE',
            entityType: 'MediaAsset',
            entityId: id,
            changes: auditChanges,
         })
         return asset
      })
      if (!result) {
         return NextResponse.json(
            { message: 'MEDIA_CHANGED_DURING_REPLACEMENT' },
            { status: 409 }
         )
      }
      return NextResponse.json(result, {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error('[ADMIN_MEDIA_REPLACE_COMPLETE]', error)
      return NextResponse.json(
         { message: 'MEDIA_REPLACEMENT_FAILED' },
         { status: 502 }
      )
   }
}
