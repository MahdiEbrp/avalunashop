import { widgetState } from '../../stubs/next-cloudinary'

/** Simulate the server's verified Cloudinary registration response, not a trusted widget URL. */
export function stubSignedImageUpload(url: string) {
   const fetchMock = vi.fn((input: RequestInfo | URL) => {
      let path: string
      if (typeof input === 'string') path = input
      else if (input instanceof URL) path = input.href
      else path = input.url
      if (path === '/api/admin/uploads/sources') {
         return Promise.resolve(
            Response.json({ blob: false, cloudinary: true })
         )
      }
      if (path === '/api/admin/media/register') {
         return Promise.resolve(Response.json({ url }))
      }
      return Promise.reject(new Error(`Unexpected upload request: ${path}`))
   })
   vi.stubGlobal('fetch', fetchMock)
   return fetchMock
}

export function finishSignedImageUpload(publicId: string) {
   void widgetState.onSuccess?.({
      info: {
         public_id: publicId,
         version: 1,
         signature: 'signed-test-fixture',
      },
   })
}
