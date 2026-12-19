import { replaceCloudinaryImage } from '@/lib/cloudinary-replace'

const asset = {
   id: 'cloud-media-1',
   provider: 'Cloudinary',
   url: 'https://res.cloudinary.com/shop-cloud/image/upload/v2/avalunashop/campaign.webp',
   pathname: 'avalunashop/campaign',
   name: 'campaign.png',
   alt: null,
   mime: 'image/webp',
   bytes: 4096,
   width: 800,
   height: 600,
   folder: 'banner',
   uploadedBy: 'owner-1',
   createdAt: '2026-01-01T00:00:00.000Z',
   updatedAt: '2026-12-01T00:00:00.000Z',
   deletedAt: null,
}

class FakeUploadRequest {
   static readonly instances: FakeUploadRequest[] = []

   status = 200
   responseText = JSON.stringify({
      public_id: 'avalunashop/campaign',
      version: 2,
      signature: 'a'.repeat(40),
   })
   uploadListeners = new Map<string, (event: ProgressEvent) => void>()
   listeners = new Map<string, (event: Event) => void>()
   body: FormData | null = null
   openedUrl = ''

   constructor() {
      FakeUploadRequest.instances.push(this)
   }

   upload = {
      addEventListener: (
         type: string,
         listener: (event: ProgressEvent) => void
      ) => {
         this.uploadListeners.set(type, listener)
      },
   }

   addEventListener(type: string, listener: (event: Event) => void) {
      this.listeners.set(type, listener)
   }

   open(method: string, url: string) {
      this.openedUrl = `${method} ${url}`
   }

   send(body: FormData) {
      this.body = body
      this.uploadListeners.get('progress')?.({
         lengthComputable: true,
         loaded: 75,
         total: 100,
      } as ProgressEvent)
      this.listeners.get('load')?.(new Event('load'))
   }
}

beforeEach(() => {
   vi.stubGlobal('XMLHttpRequest', FakeUploadRequest)
})

afterEach(() => {
   vi.unstubAllGlobals()
})

describe('replaceCloudinaryImage', () => {
   it('uploads only to the signed target, reports progress, then registers the replacement', async () => {
      const fetchMock = vi.fn()
      fetchMock
         .mockResolvedValueOnce(
            Response.json({
               signature: 'signed-upload',
               timestamp: 1_700_000_000,
               apiKey: 'public-key',
               cloudName: 'shop-cloud',
               folder: 'avalunashop',
               allowedFormats: 'jpg,jpeg,png,webp,avif',
               targetPublicId: 'avalunashop/campaign',
            })
         )
         .mockResolvedValueOnce(Response.json({ asset }))
      vi.stubGlobal('fetch', fetchMock)
      const onProgress = vi.fn()
      const file = new File(['replacement'], 'campaign.webp', {
         type: 'image/webp',
      })

      const result = await replaceCloudinaryImage(
         'cloud-media-1',
         file,
         onProgress
      )

      expect(result).toEqual({ ok: true, asset })
      expect(onProgress).toHaveBeenCalledWith(75)
      expect(fetchMock).toHaveBeenNthCalledWith(
         1,
         '/api/admin/media/cloud-media-1/replace/sign',
         { method: 'POST', cache: 'no-store' }
      )
      expect(fetchMock).toHaveBeenNthCalledWith(
         2,
         '/api/admin/media/cloud-media-1/replace/complete',
         expect.objectContaining({ method: 'POST' })
      )
      const request = FakeUploadRequest.instances.at(-1)
      if (!request) throw new Error('XHR_NOT_CREATED')
      expect(request.openedUrl).toContain(
         'POST https://api.cloudinary.com/v1_1/shop-cloud/image/upload'
      )
      expect(request.body?.get('public_id')).toBe('campaign')
      expect(request.body?.get('folder')).toBe('avalunashop')
      expect(request.body?.get('overwrite')).toBe('true')
      expect(request.body?.get('invalidate')).toBe('true')
   })

   it('rejects oversized or unsupported image files before asking for a signature', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      const tooLarge = new File(['x'], 'large.png', { type: 'image/png' })
      Object.defineProperty(tooLarge, 'size', { value: 6 * 1024 * 1024 })
      await expect(
         replaceCloudinaryImage('cloud-media-1', tooLarge, vi.fn())
      ).resolves.toEqual({ ok: false, message: 'FILE_TOO_LARGE' })
      await expect(
         replaceCloudinaryImage(
            'cloud-media-1',
            new File(['x'], 'document.pdf', { type: 'application/pdf' }),
            vi.fn()
         )
      ).resolves.toEqual({ ok: false, message: 'UNSUPPORTED_IMAGE_FORMAT' })
      expect(fetchMock).not.toHaveBeenCalled()
   })
})
