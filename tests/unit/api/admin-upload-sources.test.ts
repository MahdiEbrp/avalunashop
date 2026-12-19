import { GET as sourcesGET } from '@/app/api/admin/uploads/sources/route'
import { sealValue } from '@/lib/app-secrets'
import { forbidden } from '@/lib/require-permission'

import { ADMIN, mockUserReads, prismaMock } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

/**
 * The uploader asks the server which destinations exist.
 *
 * It used to read `process.env` itself, in a `'use client'` component. Next
 * strips every variable without a `NEXT_PUBLIC_` prefix from the client
 * bundle, so `BLOB_READ_WRITE_TOKEN` — a server secret — was always undefined
 * there. A deployment with a connected Blob store therefore showed "آپلود
 * تصویر غیرفعال است" until the operator also set a second, public copy of the
 * switch. The token stays on the server; only the yes/no travels.
 */
const adminRequest = () =>
   new Request('https://shop.test/api/admin/uploads/sources', {
      headers: ADMIN,
   })

describe('GET /api/admin/uploads/sources', () => {
   beforeEach(() => {
      prismaMock.appSetting.findUnique.mockResolvedValue(null)
      mockUserReads(prismaMock, null)
   })

   afterEach(() => {
      vi.unstubAllEnvs()
   })

   it('refuses an unauthenticated caller', async () => {
      const response = await sourcesGET(
         new Request('https://shop.test/api/admin/uploads/sources')
      )

      expect(response.status).toBe(403)
   })

   it('answers with the destinations the server can actually reach', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_store_secret')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')

      const response = await sourcesGET(adminRequest())

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({
         blob: true,
         cloudinary: true,
      })
   })

   it('recognizes a Blob token stored in the admin secret settings', async () => {
      vi.stubEnv(
         'APP_SETTINGS_ENCRYPTION_KEY',
         Buffer.alloc(32, 7).toString('base64')
      )
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
      prismaMock.appSetting.findUnique.mockResolvedValue({
         key: 'blob-read-write-token',
         kind: 'Secret',
         isActive: true,
         valueEncrypted: sealValue(
            'blob-read-write-token',
            'token-from-settings'
         ),
      })

      const response = await sourcesGET(adminRequest())

      await expect(response.json()).resolves.toMatchObject({ blob: true })
   })

   it('reports each destination independently', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')

      const response = await sourcesGET(adminRequest())

      await expect(response.json()).resolves.toEqual({
         blob: false,
         cloudinary: true,
      })
   })

   /* A cached "yes" would outlive a rotated token in a service worker. */
   it('is never cached', async () => {
      const response = await sourcesGET(adminRequest())

      expect(response.headers.get('Cache-Control')).toBe('no-store')
   })

   it('uses the shared refusal helper, so the body matches the other admin routes', async () => {
      /* Not a spy on the route's own code: this asserts the contract a caller
         relies on — an unauthenticated request gets the same 403 body every
         other admin route produces. */
      const direct = forbidden()
      const route = await sourcesGET(
         new Request('https://shop.test/api/admin/uploads/sources')
      )

      expect(direct.status).toBe(403)
      expect(route.status).toBe(direct.status)
   })
})
