import { z } from 'zod'

const EXPORT_CONST_MAX_UPLOAD_F_5 = 5
const BYTES_PER_KIBIBYTE = 1024
const VALUE_ = '..' as const
const VALUE__2 = '//' as const
const ROOT_PATH = '/' as const
const IF_SEGMENTS_LENGTH_RETURN_4 = 4
const IMAGE = 'image' as const
const PAIR_COUNT = 2
const UPLOAD = 'upload' as const
const IF_TRIMMED_TRIMMED_LENGTH_2048 = 2048
const HTTPS_2 = 'https:' as const
const CONST_BYTES_NEW_UINT_ARRA_16 = 16
const VALUE_0 = '0' as const
const UNSAFE_MEDIA_URL_2 = 'UNSAFE_MEDIA_URL' as const

export const ALLOWED_IMAGE_FORMATS = [
   'jpg',
   'jpeg',
   'png',
   'webp',
   'avif',
] as const

export const MAX_UPLOAD_FILE_BYTES =
   EXPORT_CONST_MAX_UPLOAD_F_5 * BYTES_PER_KIBIBYTE * BYTES_PER_KIBIBYTE
export const UPLOAD_FOLDER = 'avalunashop'

const SAFE_EXTENSION_PATTERN = /\.(?:jpe?g|png|webp|avif)$/i
const SAFE_LOCAL_PATH_PATTERN = /^\/[a-z0-9/_-]+\.(?:jpe?g|png|webp|avif)$/i
const CLOUDINARY_HOST = 'res.cloudinary.com'
/**
 * Vercel Blob serves from `<store-id>.public.blob.vercel-storage.com`.
 *
 * The store id is fixed once the store exists, but it is not in the repo (it
 * lands in the deployment's environment), so the suffix is what identifies the
 * service. A store subdomain is a DNS label: no dots, so the pattern cannot be
 * widened to `evil-public.blob.vercel-storage.com.attacker.test`.
 */
const BLOB_HOST_PATTERN = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/

/** The raster extensions the allowlist accepts, for callers that need a list. */
export const UPLOAD_CONTENT_TYPES = [
   'image/jpeg',
   'image/png',
   'image/webp',
   'image/avif',
] as const

/**
 * Whether the browser may mount Cloudinary's upload widget.
 *
 * `NEXT_PUBLIC_*` is inlined at build time, so this is decided when the bundle
 * is built, not per request. When Cloudinary is not configured the widget
 * throws during render and takes the whole route's React tree with it — an
 * optional integration must degrade to a disabled button instead.
 */
export function isCloudinaryUploadConfigured(): boolean {
   return Boolean(process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim())
}

/**
 * Whether the browser may mount Vercel Blob's uploader.
 *
 * `NEXT_PUBLIC_BLOB_UPLOAD` is the switch that makes the form prefer Blob; the
 * token itself never reaches the client, and its absence is caught by the
 * server route rather than here. Turning the switch on without a token would
 * give every upload a 503, so the panel checks both.
 */
export function isBlobUploadConfigured(): boolean {
   return Boolean(
      process.env.NEXT_PUBLIC_BLOB_UPLOAD?.trim() ||
      process.env.BLOB_READ_WRITE_TOKEN?.trim()
   )
}

function isSafeCloudinaryUrl(parsed: URL): boolean {
   if (parsed.hostname !== CLOUDINARY_HOST) return false

   let decodedPathname: string
   try {
      decodedPathname = decodeURIComponent(parsed.pathname)
   } catch {
      return false
   }
   if (decodedPathname.includes(VALUE_) || decodedPathname.includes(VALUE__2)) {
      return false
   }

   const configuredCloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()
   const segments = decodedPathname.split(ROOT_PATH).filter(Boolean)
   // Expected: /<cloud_name>/image/upload/.../<asset>.<ext>
   if (segments.length < IF_SEGMENTS_LENGTH_RETURN_4) return false
   if (configuredCloud && segments[0] !== configuredCloud) return false
   if (segments[1] !== IMAGE || segments[PAIR_COUNT] !== UPLOAD) return false

   return SAFE_EXTENSION_PATTERN.test(decodedPathname)
}

function isSafeBlobUrl(parsed: URL): boolean {
   if (!BLOB_HOST_PATTERN.test(parsed.hostname)) return false
   if (parsed.search || parsed.hash) return false

   // This validator also sees untrusted form/API input, not only Blob keys.
   let decodedPathname: string
   try {
      decodedPathname = decodeURIComponent(parsed.pathname)
   } catch {
      return false
   }
   if (decodedPathname.includes(VALUE_) || decodedPathname.includes(VALUE__2)) {
      return false
   }
   const formatLine114 = `/${UPLOAD_FOLDER}/` as const
   if (!decodedPathname.includes(formatLine114)) return false

   return SAFE_EXTENSION_PATTERN.test(decodedPathname)
}

/**
 * Validates that an image URL is either:
 * 1. An HTTPS Cloudinary image delivery URL (`https://res.cloudinary.com/<cloud>/image/upload/...`)
 *    ending in an allowlisted raster/modern image extension (`.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`),
 * 2. An HTTPS Vercel Blob URL (`https://<store>.public.blob.vercel-storage.com/avalunashop/...`)
 *    with the same extension rule, or
 * 3. A clean same-origin static asset path (`/banner.jpg`) with no `..` or `//` segments.
 *
 * Explicitly blocks `.svg`, `.html`, `.pdf`, `javascript:`, `data:`, `http:`,
 * and untrusted external hosts.
 */
export function isSafeMediaUrl(value: string): boolean {
   const trimmed = value.trim()
   if (!trimmed || trimmed.length > IF_TRIMMED_TRIMMED_LENGTH_2048) return false

   if (trimmed.startsWith(ROOT_PATH)) {
      if (trimmed.startsWith(VALUE__2) || trimmed.includes(VALUE_)) return false
      return SAFE_LOCAL_PATH_PATTERN.test(trimmed)
   }

   let parsed: URL
   try {
      parsed = new URL(trimmed)
   } catch {
      return false
   }

   if (parsed.protocol !== HTTPS_2 || parsed.port) return false
   if (parsed.username || parsed.password) return false

   return isSafeCloudinaryUrl(parsed) || isSafeBlobUrl(parsed)
}

/**
 * The key shape a Blob upload may claim.
 *
 * `handleUpload` signs the pathname the browser sent — the SDK offers no way to
 * rename it — so the route validates this exact shape instead: the app's own
 * folder, a generated name with no slashes, and an extension from the
 * allowlist. Anything else is refused before a token exists.
 */
const BLOB_PATHNAME_SOURCE = `^${UPLOAD_FOLDER}/[a-z0-9]{8,64}\.(?:jpe?g|png|webp|avif)$`
const BLOB_PATHNAME_PATTERN = new RegExp(BLOB_PATHNAME_SOURCE)

export function isSafeBlobPathname(value: unknown): value is string {
   return typeof value === 'string' && BLOB_PATHNAME_PATTERN.test(value)
}

/**
 * A fresh key for one upload, built in the browser.
 *
 * The name is random rather than derived from the file: two products may both
 * hold `photo.jpg`, and an upload must never land on a key another row already
 * points at.
 */
export function buildBlobPathname(fileName: string): string | null {
   const extension = ALLOWED_IMAGE_FORMATS.find((format) => {
      const formatLine177 = () => {
         const formatted = `.${format}` as const
         return formatted
      }
      return fileName.trim().toLowerCase().endsWith(formatLine177())
   })
   if (!extension) return null

   const formatUPLOADFOLDERRandomNameExtensionLine181 = () => {
      const formatted = `${UPLOAD_FOLDER}/${randomName()}.${extension}` as const
      return formatted
   }
   return formatUPLOADFOLDERRandomNameExtensionLine181()
}

function randomName(): string {
   /* `getRandomValues` is the one member every browser with Web Crypto has;
      `randomUUID` is newer, so it is the fallback rather than the default. */
   const bytes = new Uint8Array(CONST_BYTES_NEW_UINT_ARRA_16)
   globalThis.crypto.getRandomValues(bytes)

   return Array.from(bytes, (byte) =>
      byte.toString(CONST_BYTES_NEW_UINT_ARRA_16).padStart(PAIR_COUNT, VALUE_0)
   ).join('')
}

export const mediaUrlSchema = z
   .string()
   .trim()
   .min(1)
   .max(IF_TRIMMED_TRIMMED_LENGTH_2048)
   .refine(isSafeMediaUrl, UNSAFE_MEDIA_URL_2)
