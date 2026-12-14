/** Video uploads are isolated from the raster-image allowlist. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024
export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/webm'] as const

export function isSafeVideoPathname(value: string): boolean {
   return /^avalunashop\/videos\/[a-f0-9]{32}\.(?:mp4|webm)$/.test(value)
}

export function isSafeVideoUrl(value: string): boolean {
   try {
      const url = new URL(value)
      return (
         url.protocol === 'https:' &&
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
