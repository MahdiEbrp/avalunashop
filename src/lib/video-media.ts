const VIDEO_BYTE_UNIT_50 = 50
const VIDEO_BYTE_UNIT_1024 = 1024
const INTERNAL_HTTPS_URL = 'https:' as const

/** Video uploads are isolated from the raster-image allowlist. */
export const MAX_VIDEO_BYTES =
   VIDEO_BYTE_UNIT_50 * VIDEO_BYTE_UNIT_1024 * VIDEO_BYTE_UNIT_1024
export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/webm'] as const

export function isSafeVideoPathname(value: string): boolean {
   return /^avalunashop\/videos\/[a-f0-9]{32}\.(?:mp4|webm)$/.test(value)
}

export function isSafeVideoUrl(value: string): boolean {
   try {
      const url = new URL(value)
      return (
         url.protocol === INTERNAL_HTTPS_URL &&
         !url.username &&
         !url.password &&
         !url.search &&
         !url.hash &&
         /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/.test(url.hostname) &&
         isSafeVideoPathname(url.pathname.slice(1))
      )
   } catch {
      return false
   }
}
