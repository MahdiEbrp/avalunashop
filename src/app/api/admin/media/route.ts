import { readSecret } from '@/lib/app-secrets'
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
import { adminId } from '@/lib/require-admin'
import { forbidden } from '@/lib/require-permission'
import { list as listBlobs } from '@vercel/blob'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const querySchema = z.object({
   source: z.enum(['blob', 'cloudinary']).optional(),
   cursor: z.string().min(1).max(2048).optional(),
})
const PAGE_SIZE = 48

interface MediaAsset {
   url: string
   name: string
   uploadedAt: string
   size: number
}

interface CloudinaryResource {
   secure_url?: string
   public_id?: string
   format?: string
   created_at?: string
   bytes?: number
}

async function availableSources() {
   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const cloudApiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const cloudApiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
   const blobToken =
      (await readSecret('blob-read-write-token')) ??
      process.env.BLOB_READ_WRITE_TOKEN?.trim()

   return {
      cloudinary: Boolean(cloudName && cloudApiKey && cloudApiSecret),
      blob: Boolean(blobToken),
   }
}

async function listBlobAssets(
   cursor: string | undefined,
   token: string
): Promise<{ assets: MediaAsset[]; nextCursor: string | null }> {
   const page = await listBlobs({
      prefix: `${UPLOAD_FOLDER}/`,
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
      token,
   })
   const assets = page.blobs
      .filter(
         (blob) =>
            blob.pathname.startsWith(`${UPLOAD_FOLDER}/`) &&
            isSafeMediaUrl(blob.url)
      )
      .map((blob) => ({
         url: blob.url,
         name: blob.pathname.split('/').at(-1) ?? blob.pathname,
         uploadedAt: blob.uploadedAt.toISOString(),
         size: blob.size,
      }))

   return {
      assets,
      nextCursor: page.hasMore ? (page.cursor ?? null) : null,
   }
}

async function listCloudinaryAssets(
   cursor: string | undefined
): Promise<{ assets: MediaAsset[]; nextCursor: string | null }> {
   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const apiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
   if (
      !cloudName ||
      !apiKey ||
      !apiSecret ||
      !/^[a-z0-9_-]+$/i.test(cloudName)
   ) {
      throw new Error('MEDIA_SOURCE_NOT_CONFIGURED')
   }

   const search = new URLSearchParams({
      prefix: `${UPLOAD_FOLDER}/`,
      max_results: String(PAGE_SIZE),
   })
   if (cursor) search.set('next_cursor', cursor)
   const authorization = Buffer.from([apiKey, apiSecret].join(':')).toString(
      'base64'
   )
   const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload?${search}`,
      {
         headers: { Authorization: `Basic ${authorization}` },
         cache: 'no-store',
         signal: AbortSignal.timeout(8000),
      }
   )
   if (!response.ok) throw new Error('MEDIA_LIBRARY_UNAVAILABLE')

   const result = (await response.json()) as {
      resources?: CloudinaryResource[]
      next_cursor?: string
   }
   const allowedFormats = new Set<string>(ALLOWED_IMAGE_FORMATS)
   const assets = (result.resources ?? [])
      .filter(
         (
            asset
         ): asset is CloudinaryResource & {
            public_id: string
            secure_url: string
            format: string
         } =>
            typeof asset.public_id === 'string' &&
            asset.public_id.startsWith(`${UPLOAD_FOLDER}/`) &&
            typeof asset.secure_url === 'string' &&
            typeof asset.format === 'string' &&
            allowedFormats.has(asset.format.toLowerCase()) &&
            isSafeMediaUrl(asset.secure_url)
      )
      .map((asset) => ({
         url: asset.secure_url,
         name: `${asset.public_id.split('/').at(-1) ?? 'image'}.${asset.format}`,
         uploadedAt: asset.created_at ?? '',
         size: asset.bytes ?? 0,
      }))

   return { assets, nextCursor: result.next_cursor ?? null }
}

/** Browse image assets stored in the configured provider, without exposing secrets. */
export async function GET(request: Request) {
   const actor = adminId(request)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-media-library', clientIp(request), actor),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const url = new URL(request.url)
   const parsed = querySchema.safeParse({
      source: url.searchParams.get('source') ?? undefined,
      cursor: url.searchParams.get('cursor') ?? undefined,
   })
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_QUERY' },
         { status: 400 }
      )
   }

   const sources = await availableSources()
   if (!parsed.data.source) {
      return NextResponse.json(
         {
            sources: (['blob', 'cloudinary'] as const).filter(
               (source) => sources[source]
            ),
         },
         { headers: { 'Cache-Control': 'no-store' } }
      )
   }

   try {
      let result: { assets: MediaAsset[]; nextCursor: string | null }
      if (parsed.data.source === 'blob') {
         const token =
            (await readSecret('blob-read-write-token')) ??
            process.env.BLOB_READ_WRITE_TOKEN?.trim()
         if (!token) {
            return NextResponse.json(
               { message: 'MEDIA_SOURCE_NOT_CONFIGURED' },
               { status: 503 }
            )
         }
         result = await listBlobAssets(parsed.data.cursor, token)
      } else {
         if (!sources.cloudinary) {
            return NextResponse.json(
               { message: 'MEDIA_SOURCE_NOT_CONFIGURED' },
               { status: 503 }
            )
         }
         result = await listCloudinaryAssets(parsed.data.cursor)
      }

      return NextResponse.json(
         { ...result, source: parsed.data.source },
         { headers: { 'Cache-Control': 'no-store' } }
      )
   } catch {
      return NextResponse.json(
         { message: 'MEDIA_LIBRARY_UNAVAILABLE' },
         { status: 502 }
      )
   }
}
