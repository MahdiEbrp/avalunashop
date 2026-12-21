import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { readSecret } from '@/lib/app-secrets'
import {
   ALLOWED_IMAGE_FORMATS,
   UPLOAD_FOLDER,
   isSafeMediaUrl,
} from '@/lib/media-url'
import { del, list as listBlobs } from '@vercel/blob'
import { createHash } from 'node:crypto'

export type MediaProviderId = 'Blob' | 'Cloudinary'

export interface ProviderMediaAsset {
   provider: MediaProviderId
   url: string
   pathname: string
   name: string
   mime: string
   bytes: number
   width: number | null
   height: number | null
   createdAt: Date
}

export interface ProviderMediaPage {
   assets: ProviderMediaAsset[]
   nextCursor: string | null
}

const PAGE_SIZE = 48
const FORMAT_TO_MIME: Record<string, string> = {
   jpg: 'image/jpeg',
   jpeg: 'image/jpeg',
   png: 'image/png',
   webp: 'image/webp',
   avif: 'image/avif',
}

export async function configuredMediaProviders(): Promise<MediaProviderId[]> {
   const blobToken = await readBlobToken()
   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const cloudApiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const cloudApiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
   return [
      ...(blobToken ? (['Blob'] as const) : []),
      ...(cloudName && cloudApiKey && cloudApiSecret
         ? (['Cloudinary'] as const)
         : []),
   ]
}

export async function listProviderMedia(
   provider: MediaProviderId,
   cursor?: string
): Promise<ProviderMediaPage> {
   if (provider === 'Blob') return listBlobMedia(cursor)
   return listCloudinaryMedia(cursor)
}

function isSafeProviderPathSegment(segment: string): boolean {
   if (segment.length === 0 || segment.includes('..')) return false
   for (const character of segment) {
      if (character !== '.' && !/[a-z0-9_-]/i.test(character)) return false
   }
   return true
}

export async function deleteProviderMedia(
   provider: MediaProviderId,
   pathname: string,
   url: string
): Promise<void> {
   const safePathname =
      pathname.startsWith(`${UPLOAD_FOLDER}/`) &&
      pathname.split('/').every((segment) => isSafeProviderPathSegment(segment))
   if (!safePathname || !isSafeMediaUrl(url)) {
      throw new Error('UNSAFE_MEDIA_REFERENCE')
   }
   if (provider === 'Blob') {
      const token = await readBlobToken()
      if (!token) throw new Error('MEDIA_SOURCE_NOT_CONFIGURED')
      await del(url, { token })
      return
   }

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
   const timestamp = Math.floor(Date.now() / 1000)
   const params = {
      invalidate: 'true',
      public_id: pathname,
      timestamp: String(timestamp),
   }
   const serialized = Object.keys(params)
      .toSorted((a, b) => a.localeCompare(b))
      .map((key) => `${key}=${params[key as keyof typeof params]}`)
      .join('&')
   // SHA-1 is required by Cloudinary's signed Admin API protocol.
   // eslint-disable-next-line sonarjs/hashing -- Cloudinary mandates this signature digest.
   const signature = createHash('sha1')
      .update(`${serialized}${apiSecret}`)
      .digest('hex')
   const basicAuth = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')
   const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`
   const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
         Authorization: `Basic ${basicAuth}`,
         'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ ...params, api_key: apiKey, signature }),
      cache: FETCH_CACHE_NO_STORE,
      signal: AbortSignal.timeout(8000),
   })
   if (!response.ok) throw new Error('MEDIA_PROVIDER_DELETE_FAILED')
   const result = (await response.json()) as { result?: string }
   if (result.result !== 'ok' && result.result !== 'not found') {
      throw new Error('MEDIA_PROVIDER_DELETE_FAILED')
   }
}

async function readBlobToken(): Promise<string | null> {
   return (
      (await readSecret('blob-read-write-token')) ??
      process.env.BLOB_READ_WRITE_TOKEN?.trim() ??
      null
   )
}

async function listBlobMedia(cursor?: string): Promise<ProviderMediaPage> {
   const token = await readBlobToken()
   if (!token) throw new Error('MEDIA_SOURCE_NOT_CONFIGURED')

   const page = await listBlobs({
      prefix: `${UPLOAD_FOLDER}/`,
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
      token,
   })
   const assets = page.blobs.flatMap((blob) => {
      const extension = blob.pathname.split('.').at(-1)?.toLowerCase() ?? ''
      const mime = FORMAT_TO_MIME[extension] ?? ''
      if (
         !blob.pathname.startsWith(`${UPLOAD_FOLDER}/`) ||
         !isSafeMediaUrl(blob.url) ||
         !Object.values(FORMAT_TO_MIME).includes(mime) ||
         !ALLOWED_IMAGE_FORMATS.includes(
            extension as (typeof ALLOWED_IMAGE_FORMATS)[number]
         )
      ) {
         return []
      }
      return [
         {
            provider: 'Blob' as const,
            url: blob.url,
            pathname: blob.pathname,
            name: blob.pathname.split('/').at(-1) ?? blob.pathname,
            mime,
            bytes: blob.size,
            width: null,
            height: null,
            createdAt: blob.uploadedAt,
         },
      ]
   })

   return {
      assets,
      nextCursor: page.hasMore ? (page.cursor ?? null) : null,
   }
}

interface CloudinaryResource {
   secure_url?: unknown
   public_id?: unknown
   format?: unknown
   created_at?: unknown
   bytes?: unknown
   width?: unknown
   height?: unknown
}

async function listCloudinaryMedia(
   cursor?: string
): Promise<ProviderMediaPage> {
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
   const authorization = Buffer.from(`${apiKey}:${apiSecret}`).toString(
      'base64'
   )
   const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload?${search}`,
      {
         headers: { Authorization: `Basic ${authorization}` },
         cache: FETCH_CACHE_NO_STORE,
         signal: AbortSignal.timeout(8000),
      }
   )
   if (!response.ok) throw new Error('MEDIA_LIBRARY_UNAVAILABLE')

   const result = (await response.json()) as {
      resources?: CloudinaryResource[]
      next_cursor?: string
   }
   const assets = (result.resources ?? []).flatMap((resource) => {
      const publicId =
         typeof resource.public_id === 'string' ? resource.public_id : ''
      const secureUrl =
         typeof resource.secure_url === 'string' ? resource.secure_url : ''
      const format =
         typeof resource.format === 'string'
            ? resource.format.toLowerCase()
            : ''
      const mime = FORMAT_TO_MIME[format]
      const createdAt =
         typeof resource.created_at === 'string'
            ? new Date(resource.created_at)
            : null
      if (
         !publicId.startsWith(`${UPLOAD_FOLDER}/`) ||
         !isSafeMediaUrl(secureUrl) ||
         !mime ||
         !createdAt ||
         Number.isNaN(createdAt.getTime())
      ) {
         return []
      }
      return [
         {
            provider: 'Cloudinary' as const,
            url: secureUrl,
            pathname: publicId,
            name: `${publicId.split('/').at(-1) ?? 'image'}.${format}`,
            mime,
            bytes: typeof resource.bytes === 'number' ? resource.bytes : 0,
            width: typeof resource.width === 'number' ? resource.width : null,
            height:
               typeof resource.height === 'number' ? resource.height : null,
            createdAt,
         },
      ]
   })

   return { assets, nextCursor: result.next_cursor ?? null }
}
