import { readSecret } from '@/lib/app-secrets'
import { callbackUrl } from '@/lib/blob-callback-url'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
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
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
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

const LIMIT_128 = 128
const BLOB_GENERATE_CLIENT_TOKEN = 'blob.generate-client-token' as const
const LIMIT_512 = 512
const INVALID_BLOB_UPLOAD_PAYLOAD_2 = 'INVALID_BLOB_UPLOAD_PAYLOAD' as const
const BLOB = 'Blob' as const
const EMPTY_JSON_OBJECT = '{}' as const
const ROOT_PATH = '/' as const
const INVALID_UPLOAD_REQUEST_2 = 'INVALID_UPLOAD_REQUEST' as const
const BLOB_READ_WRITE_TOKEN_2 = 'blob-read-write-token' as const
const ADMIN_UPLOADS_BLOB_CALLBACK_2 = '[ADMIN_UPLOADS_BLOB_CALLBACK]' as const
const UPLOAD_CALLBACK_FAILED_2 = 'UPLOAD_CALLBACK_FAILED' as const
const MEDIA = 'media' as const
const WRITE = 'write' as const
const ADMIN_UPLOAD_BLOB = 'admin-upload-blob' as const
const BLOB_CREDENTIALS_NOT_CONFIGURED_2 =
   'BLOB_CREDENTIALS_NOT_CONFIGURED' as const
const UNSUPPORTED_IMAGE_FORMAT_2 = 'UNSUPPORTED_IMAGE_FORMAT' as const
const INVALID_REPLACEMENT_REQUEST_2 = 'INVALID_REPLACEMENT_REQUEST' as const
const ADMIN_UPLOADS_BLOB_POST_2 = '[ADMIN_UPLOADS_BLOB_POST]' as const
const UPLOAD_TOKEN_FAILED_2 = 'UPLOAD_TOKEN_FAILED' as const

const replacementClientPayloadSchema = z.object({
   assetId: z.string().min(1).max(LIMIT_128),
})

const tokenRequestSchema = z.object({
   type: z.literal(BLOB_GENERATE_CLIENT_TOKEN),
   payload: z.object({
      pathname: z.string().min(1).max(LIMIT_512),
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
      payload.replaceAssetId.length > LIMIT_128
   ) {
      throw new Error(INVALID_BLOB_UPLOAD_PAYLOAD_2)
   }

   const replacement = await prisma.mediaAsset.findFirst({
      where: { id: payload.replaceAssetId, deletedAt: null },
      select: { provider: true, pathname: true, url: true },
   })
   if (
      replacement?.provider !== BLOB ||
      replacement.pathname !== blob.pathname ||
      replacement.url !== blob.url
   ) {
      throw new Error(INVALID_BLOB_UPLOAD_PAYLOAD_2)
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
      payload = JSON.parse(tokenPayload ?? EMPTY_JSON_OBJECT) as typeof payload
   } catch {
      throw new Error(INVALID_BLOB_UPLOAD_PAYLOAD_2)
   }
   let metadata
   try {
      metadata = await head(blob.url, { token: token ?? undefined })
   } catch {
      throw new Error(INVALID_BLOB_UPLOAD_PAYLOAD_2)
   }
   const mime = metadata.contentType.toLowerCase()
   const declaredMime = blob.contentType?.toLowerCase()
   const isVideo = isSafeVideoPathname(blob.pathname)
   const allowedTypes = isVideo ? VIDEO_CONTENT_TYPES : UPLOAD_CONTENT_TYPES
   const maxSize = isVideo ? MAX_VIDEO_BYTES : MAX_UPLOAD_FILE_BYTES
   await assertReplacementTarget(payload, blob)
   const actorId =
      typeof payload.actor === 'string' && payload.actor.length <= LIMIT_128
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
      throw new Error(INVALID_BLOB_UPLOAD_PAYLOAD_2)
   }
   await saveMediaAsset(
      {
         provider: BLOB,
         url: blob.url,
         pathname: blob.pathname,
         name: blob.pathname.split(ROOT_PATH).at(-1) ?? blob.pathname,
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
async function POSTImpl(req: Request) {
   const replacementRouteId = replacementIdFromRequest(req)
   if (replacementRouteId === undefined) {
      return NextResponse.json(
         { message: INVALID_UPLOAD_REQUEST_2 },
         { status: 400 }
      )
   }

   const body = (await req.json().catch(() => null)) as HandleUploadBody | null
   if (!body) {
      return NextResponse.json(
         { message: INVALID_UPLOAD_REQUEST_2 },
         { status: 400 }
      )
   }

   /* `HandleUploadBody` is a union with a literal `type` on both arms, so this
      is a plain comparison rather than a structural probe. */
   const isTokenRequest = body.type === BLOB_GENERATE_CLIENT_TOKEN

   /* A token saved in the panel wins over the variable, which is the whole
      point of the key manager: rotate it without a redeploy. `blobUploadConfigured`
      still gates the UI, so the two read the same two places. */
   /* No `.catch` here: `readSecret` already answers a broken table or an
      unopenable ciphertext with `null` (or the variable). A catch on top would
      be a branch no input can reach — the tests would have to invent a
      rejection the function cannot produce. */
   const extraToken = await readSecret(BLOB_READ_WRITE_TOKEN_2)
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
         console.error(ADMIN_UPLOADS_BLOB_CALLBACK_2, error)
         return NextResponse.json(
            { message: UPLOAD_CALLBACK_FAILED_2 },
            { status: 400 }
         )
      }
   }

   const actor = await requirePermission(req, MEDIA, WRITE)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey(ADMIN_UPLOAD_BLOB, clientIp(req), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   if (!blobUploadConfigured() && !token) {
      return NextResponse.json(
         { message: BLOB_CREDENTIALS_NOT_CONFIGURED_2 },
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
            { message: UNSUPPORTED_IMAGE_FORMAT_2 },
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
                  throw new Error(INVALID_REPLACEMENT_REQUEST_2)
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
                  asset?.provider !== BLOB ||
                  asset.pathname !== pathname ||
                  !UPLOAD_CONTENT_TYPES.includes(
                     asset.mime as (typeof UPLOAD_CONTENT_TYPES)[number]
                  )
               ) {
                  throw new Error(INVALID_REPLACEMENT_REQUEST_2)
               }
               replaceAssetId = asset.id
            } else if (clientPayload) {
               throw new Error(INVALID_REPLACEMENT_REQUEST_2)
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
            { message: INVALID_UPLOAD_REQUEST_2 },
            { status: 400 }
         )
      }
      console.error(ADMIN_UPLOADS_BLOB_POST_2, error)
      return NextResponse.json(
         { message: UPLOAD_TOKEN_FAILED_2 },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
