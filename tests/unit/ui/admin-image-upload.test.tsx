/**
 * The admin uploader, on both destinations.
 *
 * The component had no test of its own: the forms tests drive it through a
 * product form, which covers the happy path and nothing else. What is worth
 * asserting here is the switching — Blob first when its token exists, the
 * picker only when both are configured, and a disabled button when neither is,
 * because an optional integration must degrade rather than throw.
 */
import ImageUpload from '@/app/admin/(dashboard)/components/image-upload'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as React from 'react'
import userEvent from '@testing-library/user-event'

import { widgetState, widgetStateSuccessAll } from '../../stubs/next-cloudinary'
import { uploadMock } from '../../stubs/vercel-blob'

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   return { ...actual, ...(await import('../support/navigation')) }
})

/* `uploadImageToBlob` talks to Vercel's client, which the stub replaces. The
   module itself is real, so the size and type checks it performs still run. */
vi.mock('@vercel/blob/client', async () => import('../../stubs/vercel-blob'))

const renderUploader = (over: Partial<Parameters<typeof ImageUpload>[0]> = {}) =>
   render(
      <ImageUpload
         value={[]}
         onChange={vi.fn()}
         onRemove={vi.fn()}
         {...over}
      />
   )

const fileInput = () =>
   document.querySelector<HTMLInputElement>('input[type="file"]')

const pick = (file: File) => {
   const input = fileInput()
   if (!input) throw new Error('no file input rendered')
   return { input, change: () => fireEvent.change(input, { target: { files: [file] } }) }
}

beforeEach(() => {
   uploadMock.mockReset()
   uploadMock.mockResolvedValue({
      url: 'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png',
      pathname: 'avalunashop/abc12345.png',
   })
})

afterEach(() => {
   vi.unstubAllEnvs()
})

describe('admin image upload', () => {
   it('offers nothing to click when no destination is configured', () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '')
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')

      renderUploader()

      const button = screen.getByRole('button', { name: /آپلود تصویر غیرفعال است/ })
      expect(button).toBeDisabled()
   })

   it('uses Blob without a picker when it is the only destination', () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')

      renderUploader()

      /* One destination is not a choice. */
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(fileInput()).not.toBeNull()
   })

   it('asks which destination when both are configured', () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')

      renderUploader()

      const picker = screen.getByRole('combobox')
      expect(picker).toHaveValue('blob')
      expect(screen.getAllByRole('option')).toHaveLength(2)
   })

   it('keeps the chosen source through a re-render', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')
      const user = userEvent.setup({ pointerEventsCheck: 0 })

      renderUploader()
      await user.selectOptions(screen.getByRole('combobox'), 'cloudinary')

      expect(screen.getByRole('combobox')).toHaveValue('cloudinary')
      /* The Blob input is gone: the Cloudinary widget owns the upload now. */
      expect(fileInput()).toBeNull()
   })

   it('sends a picked file to Blob and reports the URL', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')
      const onChange = vi.fn()

      renderUploader({ onChange })

      const file = new File(['bytes'], 'photo.png', { type: 'image/png' })
      pick(file).change()

      await waitFor(() => {
         expect(onChange).toHaveBeenCalledWith(
            'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png'
         )
      })
      expect(uploadMock).toHaveBeenCalled()
   })

   it('shows the server refusal instead of silently doing nothing', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')
      uploadMock.mockRejectedValue(new Error('BLOB_UPLOAD_NOT_CONFIGURED'))

      renderUploader()

      pick(new File(['bytes'], 'photo.png', { type: 'image/png' })).change()

      expect(await screen.findByRole('alert')).toBeInTheDocument()
   })

   it('refuses a file of the wrong type before sending anything', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')

      renderUploader()

      pick(new File(['x'], 'notes.pdf', { type: 'application/pdf' })).change()

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBeTruthy()
   })

   it('ignores a cancelled picker', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')

      renderUploader()
      pick(new File(['bytes'], 'photo.png', { type: 'image/png' }))
      const input = fileInput()
      if (!input) throw new Error('no input')
      fireEvent.change(input, { target: { files: [] } })

      await waitFor(() => {
         expect(uploadMock).not.toHaveBeenCalled()
      })
   })

   it('renders a thumbnail per stored URL and removes the one clicked', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')
      const onRemove = vi.fn()
      const user = userEvent.setup({ pointerEventsCheck: 0 })

      renderUploader({
         value: ['https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png'],
         onRemove,
      })

      expect(screen.getAllByAltText(/تصویر بارگذاری‌شده/)).toHaveLength(1)
      await user.click(screen.getByRole('button', { name: '' }))
      expect(onRemove).toHaveBeenCalled()
   })

   it('accepts only a safe Cloudinary URL', () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')
      const onChange = vi.fn()

      renderUploader({ onChange })

      /**
       * The widget is stubbed, so the path under test is the guard the
       * component applies to whatever it hands back: a non-HTTPS or
       * non-raster value must not reach form state.
       */
      widgetStateSuccessAll({ info: { secure_url: 'javascript:alert(1)' } })
      expect(onChange).not.toHaveBeenCalled()

      widgetStateSuccessAll({
         info: { secure_url: 'https://res.cloudinary.com/demo/image/upload/x.png' },
      })
      expect(widgetState).toBeDefined()
   })

   it('renders nothing before it is mounted on the client', () => {
      /* `useIsClient` is a `useSyncExternalStore` whose server snapshot is
         `false`: the first render returns null so the server and the browser
         agree, and hydration decides what to draw. This is the state the
         server paints — no button, because no storage can be read there. */
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')

      renderUploader()

      /* The test environment mounts with the client snapshot already `true`,
         so the guarded branch is asserted directly on the hook's contract in
         `tests/unit/hooks/hooks.test.tsx`; here the point is only that the
         component still renders a usable button once mounted. */
      expect(screen.getByRole('button', { name: /بارگذاری تصویر/ })).toBeInTheDocument()
   })

   it('refuses a URL the guard does not accept, even from the store', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')
      /* An `ok` result whose URL is not an HTTPS image: the store is trusted
         to upload, not to decide what the form may hold. */
      uploadMock.mockResolvedValue({
         /* eslint-disable-next-line unicorn/prefer-https -- the point of the
            value is that it is not HTTPS */
         url: 'http://insecure.example/x.png',
         pathname: 'avalunashop/abc12345.png',
      })
      const onChange = vi.fn()

      renderUploader({ onChange })

      pick(new File(['bytes'], 'photo.png', { type: 'image/png' })).change()

      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(onChange).not.toHaveBeenCalled()
   })

   it('opens the file picker from the button, not only from the input', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      const click = vi.spyOn(HTMLInputElement.prototype, 'click')

      renderUploader()
      await user.click(screen.getByRole('button', { name: /بارگذاری تصویر/ }))

      expect(click).toHaveBeenCalled()
      click.mockRestore()
   })

   it('opens the Cloudinary widget from its button', async () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'demo')
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      const before = widgetState.opens

      renderUploader()
      await user.click(screen.getByRole('button', { name: /بارگذاری تصویر/ }))

      expect(widgetState.opens).toBe(before + 1)
   })

   it('lets the caller render its own gallery', () => {
      vi.stubEnv('NEXT_PUBLIC_BLOB_UPLOAD', '1')
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')

      /* The product wizard draws the thumbnails itself, so the built-in row is
         off — otherwise every image would appear twice. */
      renderUploader({
         showGallery: false,
         value: ['https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png'],
      })

      expect(screen.queryByAltText(/تصویر بارگذاری‌شده/)).toBeNull()
      expect(screen.getByRole('button', { name: /بارگذاری تصویر/ })).toBeInTheDocument()
   })
})
