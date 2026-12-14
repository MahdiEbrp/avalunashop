import {
   ALLOWED_IMAGE_FORMATS,
   UPLOAD_FOLDER,
   buildBlobPathname,
   isBlobUploadConfigured,
   isCloudinaryUploadConfigured,
   isSafeBlobPathname,
   isSafeMediaUrl,
   mediaUrlSchema,
} from '@/lib/media-url'

const BLOB_HOST = 'store1.public.blob.vercel-storage.com'

const blob = (path: string, host = BLOB_HOST) => `https://${host}/${path}`

describe('Vercel Blob media URLs', () => {
   it('accepts a public blob URL inside the app folder', () => {
      expect(isSafeMediaUrl(blob(`${UPLOAD_FOLDER}/abc123def456.png`))).toBe(
         true
      )
      expect(isSafeMediaUrl(blob(`${UPLOAD_FOLDER}/a.webp`))).toBe(true)
      expect(isSafeMediaUrl(blob(`${UPLOAD_FOLDER}/a.avif`))).toBe(true)
      expect(isSafeMediaUrl(blob(`${UPLOAD_FOLDER}/a.jpeg`))).toBe(true)
   })

   it('rejects a blob URL outside the app folder', () => {
      expect(isSafeMediaUrl(blob('other/abc.png'))).toBe(false)
      expect(isSafeMediaUrl(blob('abc.png'))).toBe(false)
      /* A folder name that merely contains the app's name. */
      expect(isSafeMediaUrl(blob('not-avalunashop/abc.png'))).toBe(false)
   })

   it('rejects the executable and document extensions', () => {
      for (const extension of ['svg', 'html', 'pdf', 'php', 'js']) {
         expect(
            isSafeMediaUrl(blob(`${UPLOAD_FOLDER}/payload.${extension}`))
         ).toBe(false)
      }
   })

   it('rejects a look-alike host', () => {
      expect(
         isSafeMediaUrl(
            blob(
               `${UPLOAD_FOLDER}/a.png`,
               'store1.public.blob.vercel-storage.com.evil.test'
            )
         )
      ).toBe(false)
      expect(
         isSafeMediaUrl(
            blob(
               `${UPLOAD_FOLDER}/a.png`,
               'evil-test.public.blob.vercel-storage.com'
            )
         )
      ).toBe(true)
      /* A dot inside the store label would let the suffix check be gamed. */
      expect(
         isSafeMediaUrl(
            blob(`${UPLOAD_FOLDER}/a.png`, 'a.b.public.blob.vercel-storage.com')
         )
      ).toBe(false)
      expect(
         isSafeMediaUrl(
            blob(`${UPLOAD_FOLDER}/a.png`, 'blob.vercel-storage.com')
         )
      ).toBe(false)
   })

   it('rejects a query or hash, which is how a signed URL would leak in', () => {
      expect(
         isSafeMediaUrl(
            `https://store1.public.blob.vercel-storage.com/${UPLOAD_FOLDER}/a.png?download=1`
         )
      ).toBe(false)
      expect(
         isSafeMediaUrl(
            `https://store1.public.blob.vercel-storage.com/${UPLOAD_FOLDER}/a.png#x`
         )
      ).toBe(false)
   })

   it('rejects encoded traversal and plain http', () => {
      expect(
         isSafeMediaUrl(
            `https://store1.public.blob.vercel-storage.com/${UPLOAD_FOLDER}/..%2f/a.png`
         )
      ).toBe(false)
      /* Plain HTTP, built from a variable so the linter's https preference
         does not rewrite the very scheme the test is about. */
      const insecure = `http://${BLOB_HOST}/${UPLOAD_FOLDER}/a.png`
      expect(isSafeMediaUrl(insecure)).toBe(false)
   })

   it.each(['%', '%ZZ', '%E0%A4%A'])(
      'rejects malformed Blob escapes without throwing: %s',
      (escape) => {
         const url = blob(`${UPLOAD_FOLDER}/${escape}.png`)
         expect(isSafeMediaUrl(url)).toBe(false)
         expect(mediaUrlSchema.safeParse(url).success).toBe(false)
      }
   )

   it.each([
      `https://${BLOB_HOST}:8443/${UPLOAD_FOLDER}/a.png`,
      'https://res.cloudinary.com:8443/demo/image/upload/a.png',
   ])('rejects a nonstandard media port: %s', (url) => {
      expect(isSafeMediaUrl(url)).toBe(false)
      expect(mediaUrlSchema.safeParse(url).success).toBe(false)
   })

   it('accepts explicit default HTTPS ports and ordinary escaped Blob filenames', () => {
      expect(
         isSafeMediaUrl(`https://${BLOB_HOST}:443/${UPLOAD_FOLDER}/a.png`)
      ).toBe(true)
      expect(
         isSafeMediaUrl(
            'https://res.cloudinary.com:443/demo/image/upload/a.png'
         )
      ).toBe(true)
      expect(isSafeMediaUrl(blob(`${UPLOAD_FOLDER}/photo%20one.png`))).toBe(
         true
      )
   })

   it('leaves the Cloudinary rules untouched', () => {
      expect(
         isSafeMediaUrl(
            'https://res.cloudinary.com/demo/image/upload/v1/avalunashop/bag.webp'
         )
      ).toBe(true)
      expect(
         isSafeMediaUrl(
            'https://res.cloudinary.com/demo/raw/upload/v1/payload.png'
         )
      ).toBe(false)
   })

   it('the schema accepts a blob URL and rejects a bad one', () => {
      expect(
         mediaUrlSchema.safeParse(blob(`${UPLOAD_FOLDER}/abc.png`)).success
      ).toBe(true)
      const rejected = mediaUrlSchema.safeParse(blob('elsewhere/abc.svg'))
      expect(rejected.success).toBe(false)
   })

   it('each allowlisted format is a real image type', () => {
      expect([...ALLOWED_IMAGE_FORMATS]).toEqual([
         'jpg',
         'jpeg',
         'png',
         'webp',
         'avif',
      ])
   })
})

describe('Blob pathnames', () => {
   it('builds a key inside the app folder with the file extension', () => {
      const pathname = buildBlobPathname('product photo.PNG')

      expect(pathname).not.toBeNull()
      expect(pathname?.startsWith(`${UPLOAD_FOLDER}/`)).toBe(true)
      expect(pathname?.endsWith('.png')).toBe(true)
      expect(isSafeBlobPathname(pathname)).toBe(true)
   })

   it('refuses a file whose extension is not an allowed image', () => {
      for (const name of ['a.svg', 'a.html', 'a.pdf', 'no-extension', 'a']) {
         expect(buildBlobPathname(name)).toBeNull()
      }
   })

   it('never derives the name from the file, so two uploads cannot collide', () => {
      const first = buildBlobPathname('same.jpg')
      const second = buildBlobPathname('same.jpg')

      expect(first).not.toBe(second)
   })

   it('only accepts the exact key shape it generated', () => {
      expect(isSafeBlobPathname(`${UPLOAD_FOLDER}/abc12345.png`)).toBe(true)
      /* Too short, wrong folder, sub-path, uppercase, bad type, non-string. */
      expect(isSafeBlobPathname(`${UPLOAD_FOLDER}/abc.png`)).toBe(false)
      expect(isSafeBlobPathname(`other/abc12345.png`)).toBe(false)
      expect(isSafeBlobPathname(`${UPLOAD_FOLDER}/a/b12345678.png`)).toBe(false)
      expect(isSafeBlobPathname(`${UPLOAD_FOLDER}/ABC12345.png`)).toBe(false)
      expect(isSafeBlobPathname(`${UPLOAD_FOLDER}/abc12345.svg`)).toBe(false)
      /* The signature takes one required argument, so "no argument at all" is
         a compile error rather than a case to assert. A non-string is what a
         query string or a JSON body can actually hand it. */
      expect(isSafeBlobPathname(42)).toBe(false)
   })
})

describe('optional upload configuration', () => {
   afterEach(() => vi.unstubAllEnvs())

   it('requires a nonblank Cloudinary cloud name', () => {
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')
      delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
      expect(isCloudinaryUploadConfigured()).toBe(false)
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', ' '.repeat(3))
      expect(isCloudinaryUploadConfigured()).toBe(false)
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', ' demo ')
      expect(isCloudinaryUploadConfigured()).toBe(true)
   })

   it('accepts either Blob configuration source and rejects blank values', () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '')
      delete process.env.NEXT_PUBLIC_BLOB_UPLOAD
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
      delete process.env.BLOB_READ_WRITE_TOKEN
      expect(isBlobUploadConfigured()).toBe(false)
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', ' '.repeat(3))
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', ' '.repeat(3))
      expect(isBlobUploadConfigured()).toBe(false)
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      expect(isBlobUploadConfigured()).toBe(true)
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '')
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'test-placeholder')
      expect(isBlobUploadConfigured()).toBe(true)
   })
})
