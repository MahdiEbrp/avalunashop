import { POST } from '@/app/api/admin/media/register/route'
import { createHash } from 'node:crypto'

import {
   ADMIN,
   json,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const publicId = 'avalunashop/image-1'
const version = 1_700_000_000
// Cloudinary protocol fixture: response signatures are SHA-1 digests.
// eslint-disable-next-line sonarjs/hashing -- Cloudinary fixture uses its mandated SHA-1 signature.
const signature = createHash('sha1')
   .update(`public_id=${publicId}&version=${version}cloud-secret`)
   .digest('hex')
const resource = {
   public_id: publicId,
   secure_url:
      'https://res.cloudinary.com/demo/image/upload/v1700000000/avalunashop/image-1.png',
   format: 'png',
   bytes: 2500,
   width: 800,
   height: 600,
   created_at: '2026-01-01T00:00:00.000Z',
}

beforeEach(() => {
   silenceConsole()
   mockUserReads(prismaMock, null)
   prismaMock.mediaAsset.findUnique.mockResolvedValue(null)
   prismaMock.mediaAsset.upsert.mockResolvedValue({
      id: 'media-1',
      url: resource.secure_url,
   })
})

afterEach(() => {
   vi.unstubAllEnvs()
   vi.unstubAllGlobals()
})

describe('POST /api/admin/media/register', () => {
   it('requires media write access before inspecting provider data', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
         id: 'owner-1',
         isActive: true,
         roles: [{ roleId: 'support' }],
      })
      vi.stubGlobal('fetch', vi.fn())

      const response = await POST(
         json({ public_id: publicId, version, signature }, ADMIN)
      )

      expect(response.status).toBe(403)
      expect(fetch).not.toHaveBeenCalled()
   })

   it('verifies the provider signature, re-fetches the object, then saves trusted metadata', async () => {
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')
      vi.stubEnv('CLOUDINARY_API_KEY', 'cloud-key')
      vi.stubEnv('CLOUDINARY_API_SECRET', 'cloud-secret')
      const fetchMock = vi.fn().mockResolvedValue(Response.json(resource))
      vi.stubGlobal('fetch', fetchMock)

      const response = await POST(
         json({ public_id: publicId, version, signature }, ADMIN)
      )

      expect(response.status).toBe(200)
      expect(fetchMock).toHaveBeenCalledOnce()
      expect(fetchMock.mock.calls[0][0]).toContain(
         '/resources/image/upload/avalunashop/image-1'
      )
      expect(prismaMock.mediaAsset.upsert).toHaveBeenCalledWith(
         expect.objectContaining({
            create: expect.objectContaining({
               provider: 'Cloudinary',
               pathname: publicId,
               mime: 'image/png',
               bytes: 2500,
               uploadedBy: 'owner-1',
            }),
         })
      )
   })

   it('rejects forged signatures and oversized provider objects', async () => {
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')
      vi.stubEnv('CLOUDINARY_API_KEY', 'cloud-key')
      vi.stubEnv('CLOUDINARY_API_SECRET', 'cloud-secret')
      const fetchMock = vi
         .fn()
         .mockResolvedValue(
            Response.json({ ...resource, bytes: 5 * 1024 * 1024 + 1 })
         )
      vi.stubGlobal('fetch', fetchMock)

      const forged = await POST(
         json(
            { public_id: publicId, version, signature: 'a'.repeat(40) },
            ADMIN
         )
      )
      expect(forged.status).toBe(400)
      expect(fetchMock).not.toHaveBeenCalled()

      const tooLarge = await POST(
         json({ public_id: publicId, version, signature }, ADMIN)
      )
      expect(tooLarge.status).toBe(400)
      expect(prismaMock.mediaAsset.upsert).not.toHaveBeenCalled()
   })
})
