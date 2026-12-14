import { MAX_UPLOAD_FILE_BYTES } from '@/lib/media-url'
import type { NextConfig } from 'next'
import { createRequire } from 'node:module'

const loadConfig = createRequire(import.meta.url)
const config = loadConfig('../../../next.config.js') as NextConfig

describe('image optimizer resource and network boundaries', () => {
   it('caps source buffering at the upload size and disables redirects', () => {
      expect(config.images?.maximumResponseBody).toBe(MAX_UPLOAD_FILE_BYTES)
      expect(config.images?.maximumRedirects).toBe(0)
   })

   it('keeps local-network fetching and SVG optimization disabled', () => {
      expect(config.images?.dangerouslyAllowLocalIP).toBe(false)
      expect(config.images?.dangerouslyAllowSVG).toBe(false)
   })

   it('only permits the existing HTTPS media hosts on the default port', () => {
      expect(config.images?.remotePatterns).toEqual([
         { protocol: 'https', hostname: 'res.cloudinary.com', port: '' },
         {
            protocol: 'https',
            hostname: '*.public.blob.vercel-storage.com',
            port: '',
         },
      ])
   })

   it('preserves negotiated formats and caching rather than disabling optimization', () => {
      expect(config.images?.formats).toEqual(['image/avif', 'image/webp'])
      expect(config.images?.minimumCacheTTL).toBe(2_678_400)
      expect(config.poweredByHeader).toBe(false)
   })
})
