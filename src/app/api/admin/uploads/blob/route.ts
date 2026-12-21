import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { readSecret } from '@/lib/app-secrets'
import { callbackUrl } from '@/lib/blob-callback-url'
import {
   MAX_UPLOAD_FILE_BYTES,
   UPLOAD_CONTENT_TYPES,
   blobUploadConfigured,
   isSafeBlobPathname,
} from '@/lib/cloudinary'
import { saveMediaAsset } from '@/lib/media-assets'
import { isSafeMediaUrl } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import {
   MAX_VIDEO_BYTES,
   VIDEO_CONTENT_TYPES,
   isSafeVideoPathname,
   isSafeVideoUrl,
} from '@/lib/video-media'
import { head } from '@vercel/blob'
import { type HandleUploadBody, handleUpload } from '@vercel/blob/client'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const replacementClientPayloadSchema = z.object({
   assetId: z.string().min(1).max(128),
})

const tokenRequestSchema = z.object({
   type: z.literal('blob.generate-client-token'),
   payload: z.object({
      pathname: z.string().min(1).max(512),
      clientPayload: z.string().nullable().optional(),
      multipart: z.boolean().optional(),
   }),
})

async function assertReplacementTarget(
   payload: { replaceAssetId?: unknown },
   blob: { url: string; pathname: string }
) {
   if (payload.replaceAssetId === undefined || payload.replaceAssetId === null)
      return
   if (
      typeof payload.replaceAssetId !== 'string' ||
      payload.replaceAssetId.length > 128
   ) {
      throw new Error('INVALID_BLOB_UPLOAD_PAYLOAD')
   }

   const replacement = await prisma.mediaAsset.findFirst({
      where: { id: payload.replaceAssetId, deletedAt: null },
      select: { provider: true, pathname: true, url: true },
   })
   if (
      replacement?.provider !== 'Blob' ||
      replacement.pathname !== blob.pathname ||
      replacement.url !== blob.url
   ) {
      throw new Error('INVALID_BLOB_UPLOAD_PAYLOAD')
   }
}

async function persistCompletedBlob(
   {
      blob,
      tokenPayload,
   }: {
      blob: { url: string; pathname: string; contentType?: string }
      tokenPayload?: string | null
   },
   token: string | null
) {
   /* `handleUpload` verifies Vercel's callback signature before this hook runs.
      Bind the trusted actor and pathname from the signed token payload. */
   let payload: {
      actor?: unknown
      pathname?: unknown
      replaceAssetId?: unknown
   }
   try {
      payload = JSON.parse(tokenPayload ?? '{}') as typeof payload
   } catch {
      throw new Error('INVALID_BLOB_UPLOAD_PAYLOAD')
   }
   let metadata
   try {
      metadata = await head(blob.url, { token: token ?? undefined })
   } catch {
      throw new Error('INVALID_BLOB_UPLOAD_PAYLOAD')
   }
   const mime = metadata.contentType.toLowerCase()
   const declaredMime = blob.contentType?.toLowerCase()
   const isVideo = isSafeVideoPathname(blob.pathname)
   const allowedTypes = isVideo ? VIDEO_CONTENT_TYPES : UPLOAD_CONTENT_TYPES
   const maxSize = isVideo ? MAX_VIDEO_BYTES : MAX_UPLOAD_FILE_BYTES
   await assertReplacementTarget(payload, blob)
   const actorId =
      typeof payload.actor === 'string' && payload.actor.length <= 128
         ? payload.actor
         : null
   if (
      !actorId ||
      payload.pathname !== blob.pathname ||
      metadata.pathname !== blob.pathname ||
      metadata.url !== blob.url ||
      (declaredMime !== undefined && declaredMime !== mime) ||
      (!isSafeBlobPathname(blob.pathname) && !isVideo) ||
      !(isVideo ? isSafeVideoUrl(blob.url) : isSafeMediaUrl(blob.url)) ||
      !(allowedTypes as readonly string[]).includes(mime) ||
      metadata.size < 0 ||
      metadata.size > maxSize
   ) {
      throw new Error('INVALID_BLOB_UPLOAD_PAYLOAD')
   }
   await saveMediaAsset(
      {
         provider: 'Blob',
         url: blob.url,
         pathname: blob.pathname,
         name: blob.pathname.split('/').at(-1) ?? blob.pathname,
         mime,
         bytes: metadata.size,
         width: null,
         height: null,
         createdAt: metadata.uploadedAt,
         uploadedBy: actorId,
      },
      actorId
   )
}

function replacementIdFromRequest(req: Request): string | null | undefined {
   const match = /^\/api\/admin\/media\/([^/]+)\/replace$/.exec(
      new URL(req.url).pathname
   )
   if (!match) return null
   try {
      return decodeURIComponent(match[1])
   } catch {
      return undefined
   }
}

/**
 * `handleUpload` answers two requests on one route: the browser asking for a
 * token, and Vercel reporting that a blob finished. The second arrives without
 * a session — it carries a signed token instead — so it is handled first and
 * only ever acknowledges; nothing is written from it.
 */
export async function POST(req: Request) {
   const replacementRouteId = replacementIdFromRequest(req)
   if (replacementRouteId === undefined) {
      return NextResponse.json(
         { message: 'INVALID_UPLOAD_REQUEST' },
         { status: 400 }
      )
   }

   const body = (await req.json().catch(() => null)) as HandleUploadBody | null
   if (!body) {
      return NextResponse.json(
         { message: 'INVALID_UPLOAD_REQUEST' },
         { status: 400 }
      )
   }

   /* `HandleUploadBody` is a union with a literal `type` on both arms, so this
      is a plain comparison rather than a structural probe. */
   const isTokenRequest = body.type === 'blob.generate-client-token'

   /* A token saved in the panel wins over the variable, which is the whole
      point of the key manager: rotate it without a redeploy. `blobUploadConfigured`
      still gates the UI, so the two read the same two places. */
   /* No `.catch` here: `readSecret` already answers a broken table or an
      unopenable ciphertext with `null` (or the variable). A catch on top would
      be a branch no input can reach — the tests would have to invent a
      rejection the function cannot produce. */
   const extraToken = await readSecret('blob-read-write-token')
   const token = extraToken ?? process.env.BLOB_READ_WRITE_TOKEN ?? null

   if (!isTokenRequest) {
      try {
         const result = await handleUpload({
            body,
            request: req,
            token: token ?? undefined,
            /* No `await` is needed and the SDK wants a promise: the checks
               are all synchronous environment reads. */
            onBeforeGenerateToken: () =>
               Promise.resolve({
                  allowedContentTypes: [...UPLOAD_CONTENT_TYPES],
                  maximumSizeInBytes: MAX_UPLOAD_FILE_BYTES,
                  addRandomSuffix: false,
               }),
            onUploadCompleted: (event) => persistCompletedBlob(event, token),
         })

         return NextResponse.json(result, { status: 200 })
      } catch (error) {
         console.error('[ADMIN_UPLOADS_BLOB_CALLBACK]', error)
         return NextResponse.json(
            { message: 'UPLOAD_CALLBACK_FAILED' },
            { status: 400 }
         )
      }
   }

   const actor = await requirePermission(req, 'media', 'write')
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-upload-blob', clientIp(req), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   if (!blobUploadConfigured() && !token) {
      return NextResponse.json(
         { message: 'BLOB_CREDENTIALS_NOT_CONFIGURED' },
         { status: 503 }
      )
   }

   try {
      const parsed = tokenRequestSchema.parse(body)

      /* The SDK signs the pathname the browser asked for and offers no rename,
         so the key is checked against the exact shape the app generates before
         a token exists. */
      const isVideo = isSafeVideoPathname(parsed.payload.pathname)
      if (!isSafeBlobPathname(parsed.payload.pathname) && !isVideo) {
         return NextResponse.json(
            { message: 'UNSUPPORTED_IMAGE_FORMAT' },
            { status: 400 }
         )
      }

      const result = await handleUpload({
         body,
         request: req,
         token: token ?? undefined,
         onBeforeGenerateToken: async (pathname, clientPayload) => {
            let replaceAssetId: string | null = null
            if (replacementRouteId) {
               const parsedClientPayload =
                  replacementClientPayloadSchema.safeParse(
                     clientPayload ? JSON.parse(clientPayload) : null
                  )
               if (
                  !parsedClientPayload.success ||
                  parsedClientPayload.data.assetId !== replacementRouteId
               ) {
                  throw new Error('INVALID_REPLACEMENT_REQUEST')
               }
               const asset = await prisma.mediaAsset.findFirst({
                  where: { id: replacementRouteId, deletedAt: null },
                  select: {
                     id: true,
                     provider: true,
                     pathname: true,
                     mime: true,
                  },
               })
               if (
                  asset?.provider !== 'Blob' ||
                  asset.pathname !== pathname ||
                  !UPLOAD_CONTENT_TYPES.includes(
                     asset.mime as (typeof UPLOAD_CONTENT_TYPES)[number]
                  )
               ) {
                  throw new Error('INVALID_REPLACEMENT_REQUEST')
               }
               replaceAssetId = asset.id
            } else if (clientPayload) {
               throw new Error('INVALID_REPLACEMENT_REQUEST')
            }

            return {
               allowedContentTypes: isVideo
                  ? [...VIDEO_CONTENT_TYPES]
                  : [...UPLOAD_CONTENT_TYPES],
               maximumSizeInBytes: isVideo
                  ? MAX_VIDEO_BYTES
                  : MAX_UPLOAD_FILE_BYTES,
               addRandomSuffix: false,
               allowOverwrite: Boolean(replaceAssetId),
               callbackUrl: callbackUrl(req),
               tokenPayload: JSON.stringify({
                  actor: actor.id,
                  pathname,
                  ...(replaceAssetId ? { replaceAssetId } : {}),
               }),
            }
         },
         onUploadCompleted: (event) => persistCompletedBlob(event, token),
      })

      return NextResponse.json(result, {
         status: 200,
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: 'INVALID_UPLOAD_REQUEST' },
            { status: 400 }
         )
      }
      console.error('[ADMIN_UPLOADS_BLOB_POST]', error)
      return NextResponse.json(
         { message: 'UPLOAD_TOKEN_FAILED' },
         { status: 500 }
      )
   }
}
