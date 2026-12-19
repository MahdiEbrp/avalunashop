import { verifyCloudinaryUploadSignature } from '@/lib/cloudinary'
import { createHash } from 'node:crypto'

describe('verifyCloudinaryUploadSignature', () => {
   const publicId = 'avalunashop/sample-image'
   const version = 1_700_000_000
   const secret = 'cloudinary-api-secret'
   // Cloudinary protocol fixture: response signatures are SHA-1 digests.
   // eslint-disable-next-line sonarjs/hashing -- Cloudinary fixture uses its mandated SHA-1 signature.
   const signature = createHash('sha1')
      .update(`public_id=${publicId}&version=${version}${secret}`)
      .digest('hex')

   it('accepts a valid provider response signature', () => {
      expect(
         verifyCloudinaryUploadSignature(publicId, version, signature, secret)
      ).toBe(true)
   })

   it('rejects a modified id, version, malformed signature, or absent secret', () => {
      expect(
         verifyCloudinaryUploadSignature(
            `${publicId}-other`,
            version,
            signature,
            secret
         )
      ).toBe(false)
      expect(
         verifyCloudinaryUploadSignature(
            publicId,
            version + 1,
            signature,
            secret
         )
      ).toBe(false)
      expect(
         verifyCloudinaryUploadSignature(
            publicId,
            version,
            'not-a-signature',
            secret
         )
      ).toBe(false)
      expect(
         verifyCloudinaryUploadSignature(publicId, version, signature, '')
      ).toBe(false)
   })
})
