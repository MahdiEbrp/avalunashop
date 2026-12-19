import { createHash, timingSafeEqual } from 'node:crypto'

import { ALLOWED_IMAGE_FORMATS, UPLOAD_FOLDER } from './media-url'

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

const SIGNABLE_KEYS = new Set([
   'allowed_formats',
   'custom_coordinates',
   'eager',
   'folder',
   'public_id',
   'source',
   'tags',
   'timestamp',
   'transformation',
   'upload_preset',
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
   nowSeconds = Math.floor(Date.now() / 1000)
): SignedUploadConfig {
   const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const apiKey = process.env.CLOUDINARY_API_KEY?.trim()
   const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim()

   if (!cloudName || !apiKey || !apiSecret) {
      throw new Error('CLOUDINARY_CREDENTIALS_NOT_CONFIGURED')
   }

   const timestamp =
      typeof rawParams.timestamp === 'number' && rawParams.timestamp > 0
         ? Math.floor(rawParams.timestamp)
         : nowSeconds

   const enforcedParams: Record<string, string> = {}
   for (const [key, val] of Object.entries(rawParams)) {
      if (SIGNABLE_KEYS.has(key) && val !== undefined && val !== '') {
         enforcedParams[key] = String(val)
      }
   }

   enforcedParams.timestamp = String(timestamp)
   enforcedParams.folder = UPLOAD_FOLDER
   enforcedParams.allowed_formats = ALLOWED_IMAGE_FORMATS.join(',')

   const serialized = Object.keys(enforcedParams)
      .toSorted((a, b) => a.localeCompare(b))
      .map((key) => `${key}=${enforcedParams[key]}`)
      .join('&')

   const signature = createHash('sha256')
      .update(`${serialized}${apiSecret}`)
      .digest('hex')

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
   // eslint-disable-next-line sonarjs/hashing -- Cloudinary mandates SHA-1 for this protocol.
   const expected = createHash('sha1')
      .update(`public_id=${publicId}&version=${version}${apiSecret}`)
      .digest()
   const supplied = Buffer.from(signature, 'hex')
   return (
      supplied.length === expected.length && timingSafeEqual(expected, supplied)
   )
}
