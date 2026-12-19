import { MediaPicker } from '@/components/admin/shared/media-picker'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
   vi.unstubAllGlobals()
})

const jsonResponse = (body: unknown) => Response.json(body)

const image = (name: string, id = name) => ({
   url: `https://store1.public.blob.vercel-storage.com/avalunashop/${id}`,
   name,
   uploadedAt: '2026-01-01T00:00:00.000Z',
   size: 1200,
})

describe('MediaPicker', () => {
   it('browses and selects a previously uploaded safe image', async () => {
      const onSelect = vi.fn()
      const fetchMock = vi
         .fn()
         .mockResolvedValueOnce(jsonResponse({ sources: ['blob'] }))
         .mockResolvedValueOnce(
            jsonResponse({ assets: [image('abc12345.webp')], nextCursor: null })
         )
      vi.stubGlobal('fetch', fetchMock)

      render(<MediaPicker onSelect={onSelect} />)
      fireEvent.click(screen.getByRole('button', { name: 'کتابخانهٔ رسانه' }))

      const asset = await screen.findByRole('button', {
         name: 'انتخاب تصویر abc12345.webp',
      })
      fireEvent.click(asset)

      expect(onSelect).toHaveBeenCalledWith(
         'https://store1.public.blob.vercel-storage.com/avalunashop/abc12345.webp'
      )
      expect(fetchMock).toHaveBeenCalledTimes(2)
   })

   it('sends the entered search term to the media API', async () => {
      const fetchMock = vi
         .fn()
         .mockResolvedValueOnce(jsonResponse({ sources: ['blob'] }))
         .mockResolvedValueOnce(jsonResponse({ assets: [], nextCursor: null }))
         .mockResolvedValueOnce(
            jsonResponse({ assets: [image('hero.webp')], nextCursor: null })
         )
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaPicker onSelect={vi.fn()} />)
      fireEvent.click(screen.getByRole('button', { name: 'کتابخانهٔ رسانه' }))

      const search = await screen.findByRole('textbox', {
         name: 'جست‌وجو بر اساس نام یا نشانی تصویر',
      })
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(2)
      })
      fireEvent.change(search, { target: { value: 'hero' } })
      fireEvent.click(
         screen.getByRole('button', {
            name: 'جست‌وجو بر اساس نام یا نشانی تصویر',
         })
      )
      expect(
         await screen.findByRole('button', { name: 'انتخاب تصویر hero.webp' })
      ).toBeVisible()
      expect(fetchMock.mock.calls[2]?.[0]).toContain('q=hero')
   })

   it('shows a recoverable error when the provider list cannot be loaded', async () => {
      const fetchMock = vi.fn().mockRejectedValue(new Error('offline'))
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaPicker onSelect={vi.fn()} />)
      fireEvent.click(screen.getByRole('button', { name: 'کتابخانهٔ رسانه' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
         'بارگیری کتابخانهٔ رسانه ناموفق بود. دوباره تلاش کنید.'
      )
   })

   it('explains when no storage provider is configured', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn().mockResolvedValue(jsonResponse({ sources: [] }))
      )
      render(<MediaPicker onSelect={vi.fn()} />)
      fireEvent.click(screen.getByRole('button', { name: 'کتابخانهٔ رسانه' }))

      expect(
         await screen.findByText(
            'هیچ سرویس رسانه‌ای برای مرور پیکربندی نشده است.'
         )
      ).toBeVisible()
   })

   it('switches providers, filters the current page, and loads the next page', async () => {
      const fetchMock = vi
         .fn()
         .mockResolvedValueOnce(
            jsonResponse({ sources: ['blob', 'cloudinary'] })
         )
         .mockResolvedValueOnce(
            jsonResponse({ assets: [image('hero.webp')], nextCursor: 'next' })
         )
         .mockResolvedValueOnce(
            jsonResponse({ assets: [image('banner.png')], nextCursor: null })
         )
         .mockResolvedValueOnce(
            jsonResponse({
               assets: [image('cloud-cover.jpg')],
               nextCursor: null,
            })
         )
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaPicker onSelect={vi.fn()} />)
      fireEvent.click(screen.getByRole('button', { name: 'کتابخانهٔ رسانه' }))

      expect(
         await screen.findByRole('button', { name: 'انتخاب تصویر hero.webp' })
      ).toBeVisible()
      const search = screen.getByRole('textbox', {
         name: 'جست‌وجو بر اساس نام یا نشانی تصویر',
      })
      fireEvent.change(search, { target: { value: 'nothing' } })
      expect(screen.getByText('تصویری در این صفحه پیدا نشد.')).toBeVisible()
      fireEvent.change(search, { target: { value: 'hero' } })
      fireEvent.change(search, { target: { value: '' } })
      fireEvent.click(screen.getByRole('button', { name: 'نمایش موارد بیشتر' }))
      expect(
         await screen.findByRole('button', { name: 'انتخاب تصویر banner.png' })
      ).toBeVisible()

      fireEvent.click(screen.getByRole('button', { name: 'Cloudinary' }))
      expect(
         await screen.findByRole('button', {
            name: 'انتخاب تصویر cloud-cover.jpg',
         })
      ).toBeVisible()
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(4)
      })
   })

   it('renders a compact, disabled trigger with an accessible name', () => {
      render(<MediaPicker compact disabled onSelect={vi.fn()} />)
      expect(
         screen.getByRole('button', { name: 'کتابخانهٔ رسانه' })
      ).toBeDisabled()
   })
})
