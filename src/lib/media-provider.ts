import { readSecret } from '@/lib/app-secrets'
import {
   ALLOWED_IMAGE_FORMATS,
   UPLOAD_FOLDER,
   isSafeMediaUrl,
} from '@/lib/media-url'
import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { isSafeVideoUrl } from '@/lib/video-media'
import { del, list as listBlobs } from '@vercel/blob'
import { createHash } from 'node:crypto'

const ROOT_PATH_2 = '/' as const
const IMAGE = 'image' as const

const BLOB = 'Blob' as const
const CLOUDINARY = 'Cloudinary' as const
const PARENT_SEGMENT = '..' as const
const DOT_SEPARATOR = '.' as const
const ROOT_PATH = '/' as const
const UNSAFE_MEDIA_REFERENCE_2 = 'UNSAFE_MEDIA_REFERENCE' as const
const MEDIA_SOURCE_NOT_CONFIGURED_2 = 'MEDIA_SOURCE_NOT_CONFIGURED' as const
const MILLISECONDS_PER_SECOND = 1000
const QUERY_PARAM_SEPARATOR = '&' as const
const SHA1 = 'sha1' as const
const HEX_DIGEST_HEX = 'hex' as const
const BASE64 = 'base64' as const
const HTTP_POST_METHOD = 'POST' as const
const APPLICATION_X_WWW_FORM_URLENCODED =
   'application/x-www-form-urlencoded' as const
const LIMIT_8000 = 8000
const MEDIA_PROVIDER_DELETE_FAILED_2 = 'MEDIA_PROVIDER_DELETE_FAILED' as const
const OK_IF_RESULT_RESULT_O = 'ok' as const
const NOT_FOUND = 'not found' as const
const BLOB_READ_WRITE_TOKEN_2 = 'blob-read-write-token' as const
const NEXT_CURSOR = 'next_cursor' as const
const MEDIA_LIBRARY_UNAVAILABLE_2 = 'MEDIA_LIBRARY_UNAVAILABLE' as const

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
   mp4: 'video/mp4',
   webm: 'video/webm',
}

const VIDEO_FORMATS = ['mp4', 'webm'] as const

export async function configuredMediaProviders(): Promise<MediaProviderId[]> {
   const blobToken = await readBlobToken()
   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const cloudApiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const cloudApiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
   return [
      ...(blobToken ? ([BLOB] as const) : []),
      ...(cloudName && cloudApiKey && cloudApiSecret
         ? ([CLOUDINARY] as const)
         : []),
   ]
}

export async function listProviderMedia(
   provider: MediaProviderId,
   cursor?: string
): Promise<ProviderMediaPage> {
   if (provider === BLOB) return listBlobMedia(cursor)
   return listCloudinaryMedia(cursor)
}

function isSafeProviderPathSegment(segment: string): boolean {
   if (segment.length === 0 || segment.includes(PARENT_SEGMENT)) return false
   for (const character of segment) {
      if (character !== DOT_SEPARATOR && !/[a-z0-9_-]/i.test(character))
         return false
   }
   return true
}

export type ProviderDeleteResult = 'deleted' | 'already-gone'

/**
 * Remove the bytes from the owning store. `already-gone` means the provider
 * confirmed the object no longer exists, so callers may still clean their
 * own record; a thrown error means the outcome is unknown and the record
 * must be kept for a retry.
 */
export async function deleteProviderMedia(
   provider: MediaProviderId,
   pathname: string,
   url: string,
   mime?: string
): Promise<ProviderDeleteResult> {
   const formatUploadFolder = `${UPLOAD_FOLDER}/` as const
   const safePathname =
      pathname.startsWith(formatUploadFolder) &&
      pathname
         .split(ROOT_PATH)
         .every((segment) => isSafeProviderPathSegment(segment))
   if (!safePathname || !(isSafeMediaUrl(url) || isSafeVideoUrl(url))) {
      throw new Error(UNSAFE_MEDIA_REFERENCE_2)
   }
   if (provider === BLOB) {
      const token = await readBlobToken()
      if (!token) throw new Error(MEDIA_SOURCE_NOT_CONFIGURED_2)
      await del(url, { token })
      return 'deleted'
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
      throw new Error(MEDIA_SOURCE_NOT_CONFIGURED_2)
   }
   const timestamp = Math.floor(Date.now() / MILLISECONDS_PER_SECOND)
   const params = {
      invalidate: 'true',
      public_id: pathname,
      timestamp: String(timestamp),
   }
   const serialized = Object.keys(params)
      .toSorted((a, b) => a.localeCompare(b))
      .map((key) => {
         const formatKeyParamsKeyAsKeyofTypeofParams = () => {
            const formatted =
               `${key}=${params[key as keyof typeof params]}` as const
            return formatted
         }
         return formatKeyParamsKeyAsKeyofTypeofParams()
      })
      .join(QUERY_PARAM_SEPARATOR)
   // SHA-1 is required by Cloudinary's signed Admin API protocol.

   const signature = createHash(SHA1)
      .update(`${serialized}${apiSecret}`)
      .digest(HEX_DIGEST_HEX)
   const formatApiKeyApiSecret = () => {
      const formatted = `${apiKey}:${apiSecret}` as const
      return formatted
   }
   const basicAuth = Buffer.from(formatApiKeyApiSecret()).toString(BASE64)
   const resourceType = mime?.startsWith('video/') ? 'video' : 'image'
   const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/destroy`
   const formatBasicBasicAuth = () => {
      const formatted = `Basic ${basicAuth}` as const
      return formatted
   }
   const response = await fetch(endpoint, {
      method: HTTP_POST_METHOD,
      headers: {
         Authorization: formatBasicBasicAuth(),
         'Content-Type': APPLICATION_X_WWW_FORM_URLENCODED,
      },
      body: new URLSearchParams({ ...params, api_key: apiKey, signature }),
      cache: FETCH_CACHE_NO_STORE,
      signal: AbortSignal.timeout(LIMIT_8000),
   })
   if (!response.ok) throw new Error(MEDIA_PROVIDER_DELETE_FAILED_2)
   const result = (await response.json()) as { result?: string }
   if (result.result === NOT_FOUND) return 'already-gone'
   if (result.result !== OK_IF_RESULT_RESULT_O) {
      throw new Error(MEDIA_PROVIDER_DELETE_FAILED_2)
   }
   return 'deleted'
}

async function readBlobToken(): Promise<string | null> {
   return (
      (await readSecret(BLOB_READ_WRITE_TOKEN_2)) ??
      process.env.BLOB_READ_WRITE_TOKEN?.trim() ??
      null
   )
}

async function listBlobMedia(cursor?: string): Promise<ProviderMediaPage> {
   const token = await readBlobToken()
   if (!token) throw new Error(MEDIA_SOURCE_NOT_CONFIGURED_2)

   const formatUploadFolder = `${UPLOAD_FOLDER}/` as const
   const page = await listBlobs({
      prefix: formatUploadFolder,
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
      token,
   })
   const assets = page.blobs.flatMap((blob) => {
      const extension =
         blob.pathname.split(DOT_SEPARATOR).at(-1)?.toLowerCase() ?? ''
      const mime = FORMAT_TO_MIME[extension] ?? ''
      const formatUploadFolder = `${UPLOAD_FOLDER}/` as const
      const isImage = ALLOWED_IMAGE_FORMATS.includes(
         extension as (typeof ALLOWED_IMAGE_FORMATS)[number]
      )
      const isVideo = VIDEO_FORMATS.includes(
         extension as (typeof VIDEO_FORMATS)[number]
      )
      if (
         !blob.pathname.startsWith(formatUploadFolder) ||
         !(isSafeMediaUrl(blob.url) || isSafeVideoUrl(blob.url)) ||
         !Object.values(FORMAT_TO_MIME).includes(mime) ||
         !(isImage || isVideo)
      ) {
         return []
      }
      return [
         {
            provider: BLOB,
            url: blob.url,
            pathname: blob.pathname,
            name: blob.pathname.split(ROOT_PATH).at(-1) ?? blob.pathname,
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
      throw new Error(MEDIA_SOURCE_NOT_CONFIGURED_2)
   }

   const formatUploadFolder = `${UPLOAD_FOLDER}/` as const
   const search = new URLSearchParams({
      prefix: formatUploadFolder,
      max_results: String(PAGE_SIZE),
   })
   if (cursor) search.set(NEXT_CURSOR, cursor)
   const formatApiKeyApiSecret = () => {
      const formatted = `${apiKey}:${apiSecret}` as const
      return formatted
   }
   const authorization = Buffer.from(formatApiKeyApiSecret()).toString(BASE64)
   const formatHttpsApiCloudinaryComV1_1CloudNameResourc = () => {
      const formatted =
         `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload?${search}` as const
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
   if (!response.ok) throw new Error(MEDIA_LIBRARY_UNAVAILABLE_2)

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
      const formatUploadFolder = `${UPLOAD_FOLDER}/` as const
      if (
         !publicId.startsWith(formatUploadFolder) ||
         !isSafeMediaUrl(secureUrl) ||
         !mime ||
         !createdAt ||
         Number.isNaN(createdAt.getTime())
      ) {
         return []
      }
      const formatPublicIdSplitAt_1ImageFormat = () => {
         const formatted =
            `${publicId.split(ROOT_PATH_2).at(-1) ?? IMAGE}.${format}` as const
         return formatted
      }
      return [
         {
            provider: CLOUDINARY,
            url: secureUrl,
            pathname: publicId,
            name: formatPublicIdSplitAt_1ImageFormat(),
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
