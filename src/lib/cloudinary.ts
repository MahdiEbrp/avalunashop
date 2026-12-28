import { createHash, timingSafeEqual } from 'node:crypto'

import { ALLOWED_IMAGE_FORMATS, UPLOAD_FOLDER } from './media-url'

const MILLISECONDS_PER_SECOND = 1000
const CLOUDINARY_CREDENTIALS_NOT_CONFIGURED_2 =
   'CLOUDINARY_CREDENTIALS_NOT_CONFIGURED' as const
const COMMA_SEPARATOR = ',' as const
const QUERY_PARAM_SEPARATOR = '&' as const
const SHA256 = 'sha256' as const
const HEX_DIGEST_HEX = 'hex' as const
const SHA1 = 'sha1' as const

export {
   ALLOWED_IMAGE_FORMATS,
   MAX_UPLOAD_FILE_BYTES,
   UPLOAD_CONTENT_TYPES,
   UPLOAD_FOLDER,
   buildBlobPathname,
   isBlobUploadConfigured,
   isCloudinaryUploadConfigured,
   isSafeBlobPathname,
   isSafeMediaUrl,
   mediaUrlSchema,
} from './media-url'

/* The general upload signature must never name an existing asset:
   `public_id` + `overwrite` would let any media:write holder replace a
   live image, bypassing the owner-only media delete. Only the scoped
   replacement flow — which binds the signature to one asset it looked
   up itself — may add those keys. */
const SIGNABLE_KEYS = new Set([
   'allowed_formats',
   'custom_coordinates',
   'eager',
   'folder',
   'source',
   'tags',
   'timestamp',
   'transformation',
   'upload_preset',
])

const SCOPED_OVERWRITE_KEYS = new Set([
   'public_id',
   'overwrite',
   'invalidate',
])

export interface SignedUploadConfig {
   signature: string
   timestamp: number
   apiKey: string
   cloudName: string
   folder: string
   allowedFormats: string
}

/**
 * Vercel Blob, judged by the only thing the server can trust: the write token.
 *
 * `NEXT_PUBLIC_BLOB_UPLOAD` lets the browser offer the option, but a token
 * that is missing here is what a 503 reports.
 */
export function blobUploadConfigured(): boolean {
   return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
}

/**
 * Produces a server-side Cloudinary upload signature restricted to safe image
 * formats and the application's upload folder.
 */
export function signCloudinaryUpload(
   rawParams: Record<string, string | number | undefined> = {},
   nowSeconds = Math.floor(Date.now() / MILLISECONDS_PER_SECOND),
   options: { scopedOverwrite?: boolean } = {}
): SignedUploadConfig {
   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const apiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()

   if (!cloudName || !apiKey || !apiSecret) {
      throw new Error(CLOUDINARY_CREDENTIALS_NOT_CONFIGURED_2)
   }

   const timestamp =
      typeof rawParams.timestamp === 'number' && rawParams.timestamp > 0
         ? Math.floor(rawParams.timestamp)
         : nowSeconds

   const signableKeys = options.scopedOverwrite
      ? new Set([...SIGNABLE_KEYS, ...SCOPED_OVERWRITE_KEYS])
      : SIGNABLE_KEYS
   const enforcedParams: Record<string, string> = {}
   for (const [key, val] of Object.entries(rawParams)) {
      if (signableKeys.has(key) && val !== undefined && val !== '') {
         enforcedParams[key] = String(val)
      }
   }

   enforcedParams.timestamp = String(timestamp)
   enforcedParams.folder = UPLOAD_FOLDER
   enforcedParams.allowed_formats = ALLOWED_IMAGE_FORMATS.join(COMMA_SEPARATOR)

   const serialized = Object.keys(enforcedParams)
      .toSorted((a, b) => a.localeCompare(b))
      .map((key) => {
         const formatKeyEnforcedParamsKey = () => {
            const formatted = `${key}=${enforcedParams[key]}` as const
            return formatted
         }
         return formatKeyEnforcedParamsKey()
      })
      .join(QUERY_PARAM_SEPARATOR)

   const signature = createHash(SHA256)
      .update(`${serialized}${apiSecret}`)
      .digest(HEX_DIGEST_HEX)

   return {
      signature,
      timestamp,
      apiKey,
      cloudName,
      folder: UPLOAD_FOLDER,
      allowedFormats: enforcedParams.allowed_formats,
   }
}

/** Verify Cloudinary's SHA-1 response signature before accepting widget data. */
export function verifyCloudinaryUploadSignature(
   publicId: string,
   version: number,
   signature: string,
   apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
): boolean {
   if (!apiSecret || !/^[a-f0-9]{40}$/i.test(signature)) return false
   // Cloudinary signs upload responses with SHA-1; this protocol-mandated digest
   // is paired with a strict hex check and constant-time comparison below.

   const formatPublicIdPublicIdVersionVersionApiSecret = () => {
      const formatted =
         `public_id=${publicId}&version=${version}${apiSecret}` as const
      return formatted
   }
   const expected = createHash(SHA1)
      .update(formatPublicIdPublicIdVersionVersionApiSecret())
      .digest()
   const supplied = Buffer.from(signature, HEX_DIGEST_HEX)
   return (
      supplied.length === expected.length && timingSafeEqual(expected, supplied)
   )
}
