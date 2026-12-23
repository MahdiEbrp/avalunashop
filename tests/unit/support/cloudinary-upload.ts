import { vi } from 'vitest'

export const verifiedCloudinaryResult = {
   info: {
      public_id: 'avalunashop/test-image',
      version: 1,
      signature: 'test-provider-signature',
   },
}

/** Mock the server-side source probe and the trusted media registration API. */
export function installCloudinaryUpload(assetUrl: string) {
   const fetchMock = vi.fn((input: RequestInfo | URL) => {
      let path: string
      if (typeof input === 'string') {
         path = input
      } else if (input instanceof URL) {
         path = input.href
      } else {
         path = input.url
      }

      if (path.includes('/api/admin/attributes')) {
         return Promise.resolve(Response.json([]))
      }

      if (path.endsWith('/api/admin/uploads/sources')) {
         return Promise.resolve(
            Response.json({ blob: false, cloudinary: true })
         )
      }

      if (path.endsWith('/api/admin/media/register')) {
         return Promise.resolve(Response.json({ url: assetUrl }))
      }

      return Promise.resolve(Response.json([]))
   })

   vi.stubGlobal('fetch', fetchMock)
   return fetchMock
}
