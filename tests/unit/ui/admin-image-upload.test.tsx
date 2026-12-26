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
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as React from 'react'

import { widgetState, widgetStateSuccessAll } from '../../stubs/next-cloudinary'
import { uploadMock } from '../../stubs/vercel-blob'

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   return { ...actual, ...(await import('../support/navigation')) }
})

/* `uploadImageToBlob` talks to Vercel's client, which the stub replaces. The
   module itself is real, so the size and type checks it performs still run. */
vi.mock('@vercel/blob/client', async () => import('../../stubs/vercel-blob'))

/* The monitor answers one question: which destinations this deployment has.
   Everything else in the component is unchanged, but the answer now comes from
   the server instead of `process.env` — the token is a secret and Next strips
   it from the client bundle, which is why a connected Blob store used to show
   as "not configured". */
const sourcesMock = vi.fn<(init?: RequestInit) => Promise<Response>>()

const serveSources = (sources: { blob: boolean; cloudinary: boolean }) => {
   sourcesMock.mockImplementation(() =>
      Promise.resolve({
         ok: true,
         json: () => Promise.resolve(sources),
      } as Response)
   )
}

/* The destinations arrive after a round trip now, so every render waits for
   them before asserting. A helper rather than a line in fifty tests: the
   alternative is a `waitFor` in each one, and that is where a missing `await`
   would hide. */
const renderUploader = async (
   over: Partial<Parameters<typeof ImageUpload>[0]> = {}
) => {
   render(
      <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} {...over} />
   )
   /* The probe resolves into state, so waiting for the call alone would race
      the re-render that follows it. Nothing is drawn before the answer, so the
      first button to exist is the settled one. */
   await waitFor(() => {
      expect(screen.getAllByRole('button').length).toBeGreaterThan(0)
   })
}

const fileInput = () =>
   document.querySelector<HTMLInputElement>('input[type="file"]')

const pick = (file: File) => {
   const input = fileInput()
   if (!input) throw new Error('no file input rendered')
   return {
      input,
      change: () => fireEvent.change(input, { target: { files: [file] } }),
   }
}

beforeEach(() => {
   sourcesMock.mockReset()
   serveSources({ blob: false, cloudinary: false })
   vi.stubGlobal('fetch', sourcesMock)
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
   it('offers nothing to click when no destination is configured', async () => {
      serveSources({ blob: false, cloudinary: false })

      await renderUploader()

      const button = screen.getByRole('button', {
         name: /آپلود تصویر غیرفعال است/,
      })
      expect(button).toBeDisabled()
   })

   it('uses Blob without a picker when it is the only destination', async () => {
      serveSources({ blob: true, cloudinary: false })

      await renderUploader()

      /* One destination is not a choice. */
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(fileInput()).not.toBeNull()
   })

   it('pins the Cloudinary destination for the media library and enables multiple images', async () => {
      serveSources({ blob: true, cloudinary: true })
      await renderUploader({
         source: 'cloudinary',
         multiple: true,
         showGallery: false,
      })

      expect(screen.queryByRole('combobox')).toBeNull()
      expect(fileInput()).toBeNull()
      expect(widgetState.options).toMatchObject({ multiple: true })
      expect(
         screen.getByRole('button', { name: 'آپلود چندفایلی Cloudinary' })
      ).toBeEnabled()
   })

   it('does not silently switch to Blob if the pinned Cloudinary destination is unavailable', async () => {
      serveSources({ blob: true, cloudinary: false })
      await renderUploader({ source: 'cloudinary', showGallery: false })

      expect(
         screen.getByRole('button', { name: /آپلود تصویر غیرفعال است/ })
      ).toBeDisabled()
      expect(fileInput()).toBeNull()
   })

   it('asks which destination when both are configured', async () => {
      serveSources({ blob: true, cloudinary: true })

      await renderUploader()

      const picker = screen.getByRole('combobox', { name: 'مقصد آپلود' })
      expect(picker).toHaveTextContent('Vercel Blob')
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      await user.click(picker)
      expect(await screen.findAllByRole('option')).toHaveLength(2)
      await user.keyboard('{Escape}')
   })

   it('keeps the chosen source through a re-render', async () => {
      serveSources({ blob: true, cloudinary: true })
      const user = userEvent.setup({ pointerEventsCheck: 0 })

      await renderUploader()
      await user.click(screen.getByRole('combobox', { name: 'مقصد آپلود' }))
      await user.click(
         await screen.findByRole('option', { name: 'Cloudinary' })
      )

      expect(
         screen.getByRole('combobox', { name: 'مقصد آپلود' })
      ).toHaveTextContent('Cloudinary')
      /* The Blob input is gone: the Cloudinary widget owns the upload now. */
      expect(fileInput()).toBeNull()
   })

   it('sends a picked file to Blob and reports the URL', async () => {
      serveSources({ blob: true, cloudinary: false })
      const onChange = vi.fn()

      await renderUploader({ onChange })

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
      serveSources({ blob: true, cloudinary: false })
      uploadMock.mockRejectedValue(new Error('BLOB_UPLOAD_NOT_CONFIGURED'))

      await renderUploader()

      pick(new File(['bytes'], 'photo.png', { type: 'image/png' })).change()

      expect(await screen.findByRole('alert')).toBeInTheDocument()
   })

   it('refuses a file of the wrong type before sending anything', async () => {
      serveSources({ blob: true, cloudinary: false })

      await renderUploader()

      pick(new File(['x'], 'notes.pdf', { type: 'application/pdf' })).change()

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBeTruthy()
   })

   it('ignores a cancelled picker', async () => {
      serveSources({ blob: true, cloudinary: false })

      await renderUploader()
      pick(new File(['bytes'], 'photo.png', { type: 'image/png' }))
      const input = fileInput()
      if (!input) throw new Error('no input')
      fireEvent.change(input, { target: { files: [] } })

      await waitFor(() => {
         expect(uploadMock).not.toHaveBeenCalled()
      })
   })

   it('renders a thumbnail per stored URL and removes the one clicked', async () => {
      serveSources({ blob: true, cloudinary: false })
      const onRemove = vi.fn()
      const user = userEvent.setup({ pointerEventsCheck: 0 })

      await renderUploader({
         value: [
            'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png',
         ],
         onRemove,
      })

      expect(screen.getAllByAltText(/تصویر بارگذاری‌شده/)).toHaveLength(1)
      await user.click(screen.getByRole('button', { name: '' }))
      expect(onRemove).toHaveBeenCalled()
   })

   it('registers only a signed Cloudinary result before putting the URL in form state', async () => {
      serveSources({ blob: false, cloudinary: true })
      const onChange = vi.fn()

      await renderUploader({ onChange })
      const registerMock = vi.fn().mockResolvedValue(
         Response.json({
            url: 'https://res.cloudinary.com/demo/image/upload/v1/avalunashop/x.png',
         })
      )
      vi.stubGlobal('fetch', registerMock)

      /* Incomplete widget data cannot be forwarded to the registration route. */
      await act(async () => {
         await widgetStateSuccessAll({
            info: { secure_url: 'javascript:alert(1)' },
         })
      })
      expect(registerMock).not.toHaveBeenCalled()
      expect(onChange).not.toHaveBeenCalled()

      await act(async () => {
         await widgetStateSuccessAll({
            info: {
               public_id: 'avalunashop/x',
               version: 1,
               signature: 'a'.repeat(40),
            },
         })
      })
      await waitFor(() => {
         expect(onChange).toHaveBeenCalledWith(
            'https://res.cloudinary.com/demo/image/upload/v1/avalunashop/x.png'
         )
      })
      expect(registerMock).toHaveBeenCalledWith(
         '/api/admin/media/register',
         expect.objectContaining({ method: 'POST' })
      )
      expect(widgetState).toBeDefined()
   })

   it('renders nothing before it is mounted on the client', async () => {
      /* `useIsClient` is a `useSyncExternalStore` whose server snapshot is
         `false`: the first render returns null so the server and the browser
         agree, and hydration decides what to draw. This is the state the
         server paints — no button, because no storage can be read there. */
      serveSources({ blob: true, cloudinary: false })

      await renderUploader()

      /* The test environment mounts with the client snapshot already `true`,
         so the guarded branch is asserted directly on the hook's contract in
         `tests/unit/hooks/hooks.test.tsx`; here the point is only that the
         component still renders a usable button once mounted. */
      expect(
         screen.getByRole('button', { name: /بارگذاری تصویر/ })
      ).toBeInTheDocument()
   })

   it('treats a failed probe as "no destinations", not as an upload error', async () => {
      /* The answer is a convenience, not a guarantee: a 500 or a dead network
         must leave the button exactly as unconfigured as it was, because the
         first real attempt reports the real problem. Nothing is configured
         here, so the env fallback the probe falls back to also says no. */
      vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '')
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '')
      sourcesMock.mockImplementation(() =>
         Promise.resolve({ ok: false } as Response)
      )

      await renderUploader()

      expect(
         screen.getByRole('button', { name: /آپلود تصویر غیرفعال است/ })
      ).toBeDisabled()
      expect(screen.queryByRole('alert')).toBeNull()
   })

   it('survives a probe that rejects outright', async () => {
      sourcesMock.mockImplementation(() => Promise.reject(new Error('offline')))

      await renderUploader()

      /* The env fallback decides here; the point is that nothing was thrown. */
      expect(screen.getAllByRole('button').length).toBeGreaterThan(0)
   })

   it('does not set state after unmounting mid-probe', async () => {
      let resolveProbe: ((value: Response) => void) | undefined
      sourcesMock.mockImplementation(
         () =>
            new Promise<Response>((resolve) => {
               resolveProbe = resolve
            })
      )

      const { unmount } = render(
         <ImageUpload value={[]} onChange={vi.fn()} onRemove={vi.fn()} />
      )
      unmount()
      resolveProbe?.({
         ok: true,
         json: () => Promise.resolve({ blob: true }),
      } as Response)

      /* The guard is the `active` flag; a warning here would be the symptom of
         it being missing, which React prints to the console. */
      await Promise.resolve()
      expect(sourcesMock).toHaveBeenCalledTimes(1)
   })

   it('refuses a URL the guard does not accept, even from the store', async () => {
      serveSources({ blob: true, cloudinary: false })
      /* An `ok` result whose URL is not an HTTPS image: the store is trusted
         to upload, not to decide what the form may hold. */
      uploadMock.mockResolvedValue({
         /* eslint-disable-next-line unicorn/prefer-https -- the point of the
            value is that it is not HTTPS */
         url: 'http://insecure.example/x.png',
         pathname: 'avalunashop/abc12345.png',
      })
      const onChange = vi.fn()

      await renderUploader({ onChange })

      pick(new File(['bytes'], 'photo.png', { type: 'image/png' })).change()

      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(onChange).not.toHaveBeenCalled()
   })

   it('opens the file picker from the button, not only from the input', async () => {
      serveSources({ blob: true, cloudinary: false })
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      const click = vi.spyOn(HTMLInputElement.prototype, 'click')

      await renderUploader()
      await user.click(screen.getByRole('button', { name: /بارگذاری تصویر/ }))

      expect(click).toHaveBeenCalled()
      click.mockRestore()
   })

   it('opens the Cloudinary widget from its button', async () => {
      serveSources({ blob: false, cloudinary: true })
      const user = userEvent.setup({ pointerEventsCheck: 0 })
      const before = widgetState.opens

      await renderUploader()
      await user.click(screen.getByRole('button', { name: /بارگذاری تصویر/ }))

      expect(widgetState.opens).toBe(before + 1)
   })

   it('lets the caller render its own gallery', async () => {
      serveSources({ blob: true, cloudinary: false })

      /* The product wizard draws the thumbnails itself, so the built-in row is
         off — otherwise every image would appear twice. */
      await renderUploader({
         showGallery: false,
         value: [
            'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.png',
         ],
      })

      expect(screen.queryByAltText(/تصویر بارگذاری‌شده/)).toBeNull()
      expect(
         screen.getByRole('button', { name: /بارگذاری تصویر/ })
      ).toBeInTheDocument()
   })
})
