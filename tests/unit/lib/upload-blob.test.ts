import { uploadErrorMessage, uploadImageToBlob } from '@/lib/upload-blob'

import { resetBlobStub, uploadMock } from '../../stubs/vercel-blob'

const file = (name = 'photo.png', type = 'image/png', size = 1024) => {
   const created = new File(['bytes'], name, { type })
   Object.defineProperty(created, 'size', { value: size })

   return created
}

beforeEach(() => {
   resetBlobStub()
})

describe('uploadImageToBlob', () => {
   it('uploads with a generated key and returns the store URL', async () => {
      const result = await uploadImageToBlob(file())

      expect(result).toEqual({
         ok: true,
         url: 'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png',
      })
      const [pathname, sent, options] = uploadMock.mock.calls[0]
      expect(String(pathname)).toMatch(/^avalunashop\/[0-9a-f]{32}\.png$/)
      expect(sent).toBeInstanceOf(File)
      expect(options).toMatchObject({
         access: 'public',
         handleUploadUrl: '/api/admin/uploads/blob',
         contentType: 'image/png',
      })
   })

   it('forwards provider upload percentage events to its caller', async () => {
      const onProgress = vi.fn()
      await uploadImageToBlob(file(), undefined, onProgress)
      const options = uploadMock.mock.calls[0][2] as {
         onUploadProgress: (event: { percentage: number }) => void
      }

      options.onUploadProgress({ percentage: 42 })
      expect(onProgress).toHaveBeenCalledWith(42)
   })

   it('overwrites the existing Blob key with a scoped asset payload', async () => {
      const result = await uploadImageToBlob(file(), {
         id: 'media-1',
         pathname: 'avalunashop/photo.png',
         mime: 'image/png',
      })

      expect(result.ok).toBe(true)
      expect(uploadMock).toHaveBeenCalledWith(
         'avalunashop/photo.png',
         expect.any(File),
         expect.objectContaining({
            handleUploadUrl: '/api/admin/media/media-1/replace',
            clientPayload: JSON.stringify({ assetId: 'media-1' }),
            contentType: 'image/png',
         })
      )
   })

   it('refuses replacement with a different MIME type', async () => {
      const result = await uploadImageToBlob(file('photo.webp', 'image/webp'), {
         id: 'media-1',
         pathname: 'avalunashop/photo.png',
         mime: 'image/png',
      })

      expect(result).toEqual({
         ok: false,
         message: 'REPLACEMENT_FORMAT_MISMATCH',
      })
      expect(uploadMock).not.toHaveBeenCalled()
   })

   it('refuses a file over the size limit without calling the store', async () => {
      const result = await uploadImageToBlob(
         file('photo.png', 'image/png', 6 * 1024 * 1024)
      )

      expect(result).toEqual({ ok: false, message: 'FILE_TOO_LARGE' })
      expect(uploadMock).not.toHaveBeenCalled()
   })

   it('refuses an extension that is not an allowed image', async () => {
      const result = await uploadImageToBlob(
         file('invoice.pdf', 'application/pdf')
      )

      expect(result).toEqual({ ok: false, message: 'UNSUPPORTED_IMAGE_FORMAT' })
      expect(uploadMock).not.toHaveBeenCalled()
   })

   it('maps the route refusals to their messages', async () => {
      uploadMock.mockRejectedValueOnce(
         new Error('BLOB_CREDENTIALS_NOT_CONFIGURED')
      )
      await expect(uploadImageToBlob(file())).resolves.toEqual({
         ok: false,
         message: 'BLOB_CREDENTIALS_NOT_CONFIGURED',
      })

      uploadMock.mockRejectedValueOnce(new Error('UNSUPPORTED_IMAGE_FORMAT'))
      await expect(uploadImageToBlob(file())).resolves.toEqual({
         ok: false,
         message: 'UNSUPPORTED_IMAGE_FORMAT',
      })
   })

   it('falls back to a generic failure for anything else', async () => {
      uploadMock.mockRejectedValueOnce(new Error('socket hang up'))
      await expect(uploadImageToBlob(file())).resolves.toEqual({
         ok: false,
         message: 'UPLOAD_FAILED',
      })

      uploadMock.mockRejectedValueOnce('a string, not an Error')
      await expect(uploadImageToBlob(file())).resolves.toEqual({
         ok: false,
         message: 'UPLOAD_FAILED',
      })
   })
})

describe('uploadErrorMessage', () => {
   it('translates every message the helper can return', () => {
      for (const message of [
         'UNSUPPORTED_IMAGE_FORMAT',
         'FILE_TOO_LARGE',
         'BLOB_CREDENTIALS_NOT_CONFIGURED',
         'UPLOAD_FAILED',
      ]) {
         expect(uploadErrorMessage(message)).not.toBe('')
      }
   })

   it('answers a generic line for a code it does not know', () => {
      expect(uploadErrorMessage('SOMETHING_NEW')).toBe(
         uploadErrorMessage('UPLOAD_FAILED')
      )
   })
})
