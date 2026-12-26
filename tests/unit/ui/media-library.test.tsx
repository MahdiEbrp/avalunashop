import { MediaLibrary } from '@/app/admin/(dashboard)/media/media-library'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { widgetState, widgetStateSuccessAll } from '../../stubs/next-cloudinary'

const asset = {
   id: 'media-1',
   provider: 'blob',
   url: 'https://store1.public.blob.vercel-storage.com/avalunashop/test.png',
   pathname: 'avalunashop/test.png',
   name: 'test.png',
   alt: 'تصویر آزمون',
   folder: null,
   mime: 'image/png',
   width: 100,
   height: 60,
   uploadedAt: '2026-01-01T00:00:00.000Z',
   size: 1024,
   usageCount: 1,
   usage: [
      { kind: 'product', id: 'p1', label: 'کالا', href: '/admin/products/p1' },
   ],
   deletedAt: null,
}

afterEach(() => {
   vi.unstubAllGlobals()
})

describe('media library', () => {
   it('loads configured sources, shows assets and gates mutations for a reader', async () => {
      const fetchMock = vi.fn((input: RequestInfo | URL) => {
         let url: string
         if (typeof input === 'string') url = input
         else if (input instanceof URL) url = input.href
         else url = input.url
         if (url.startsWith('/api/admin/media?'))
            return Promise.resolve(
               Response.json({
                  assets: [asset],
                  nextCursor: null,
                  sources: ['blob'],
                  total: 1,
               })
            )
         if (url === '/api/admin/media/media-1')
            return Promise.resolve(
               Response.json({
                  asset,
                  usage: [
                     {
                        kind: 'product',
                        id: 'p1',
                        label: 'کالا',
                        href: '/admin/products/p1',
                     },
                  ],
               })
            )
         return Promise.reject(new Error('unexpected request'))
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite={false} canDelete={false} />)
      expect(
         await screen.findByRole('button', { name: 'جزئیات test.png' })
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'همگام‌سازی' })).toBeDisabled()
      expect(
         screen.queryByRole('checkbox', { name: 'انتخاب test.png' })
      ).toBeNull()
      expect(screen.queryByRole('button', { name: 'حذف نرم رسانه' })).toBeNull()
      expect(
         screen.queryByRole('button', { name: 'حذف سخت از سرویس' })
      ).toBeNull()
      const user = userEvent.setup()
      const detailsButton = screen.getByRole('button', {
         name: 'جزئیات test.png',
      })
      await user.click(detailsButton)
      expect(
         await screen.findByRole('dialog', { name: 'جزئیات رسانه' })
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'بستن' })).toHaveFocus()
      const dialog = screen.getByRole('dialog', { name: 'جزئیات رسانه' })
      expect(
         within(dialog).getByRole('link', { name: /کالا/ })
      ).toHaveAttribute('href', '/admin/products/p1')
      expect(
         screen.getAllByRole('link', { name: /محصول: کالا/ }).length
      ).toBeGreaterThanOrEqual(1)
      expect(screen.getByLabelText('متن جایگزین')).toBeDisabled()
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/media/media-1', {
         cache: 'no-store',
      })
      await user.keyboard('{Escape}')
      await waitFor(() => {
         expect(
            screen.queryByRole('dialog', { name: 'جزئیات رسانه' })
         ).toBeNull()
      })
      expect(detailsButton).toHaveFocus()
   })

   it('allows an editor to move a selection but does not offer delete without delete permission', async () => {
      const fetchMock = vi.fn((_url: string) =>
         Promise.resolve(
            Response.json({
               assets: [asset],
               nextCursor: null,
               sources: ['blob'],
               total: 1,
            })
         )
      )
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete={false} />)
      await userEvent
         .setup()
         .click(
            await screen.findByRole('checkbox', { name: 'انتخاب test.png' })
         )
      expect(
         screen.getByRole('button', { name: 'انتقال به پوشهٔ انتخاب‌شده' })
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'حذف نرم' })).toBeNull()
      expect(fetchMock).toHaveBeenCalledTimes(1)
   })

   it('offers a clear action when filters hide all files', async () => {
      const fetchMock = vi.fn((_url: string) =>
         Promise.resolve(
            Response.json({
               assets: [],
               nextCursor: null,
               sources: ['blob'],
               total: 0,
            })
         )
      )
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      expect(await screen.findByRole('status')).toHaveTextContent(
         'هنوز رسانه‌ای ثبت نشده است.'
      )
      expect(
         screen.getByRole('button', { name: 'بارگذاری فایل' })
      ).toBeEnabled()
      await userEvent
         .setup()
         .selectOptions(
            screen.getByRole('combobox', { name: 'وضعیت استفاده' }),
            'unused'
         )
      expect(
         await screen.findByRole('button', { name: 'پاک‌کردن فیلترها' })
      ).toBeInTheDocument()
      await userEvent
         .setup()
         .click(screen.getByRole('button', { name: 'پاک‌کردن فیلترها' }))
      await waitFor(() => {
         expect(
            screen.queryByRole('button', { name: 'پاک‌کردن فیلترها' })
         ).toBeNull()
      })
      expect(
         screen.getByRole('combobox', { name: 'وضعیت استفاده' })
      ).toHaveValue('')
   })

   it('discards an earlier provider response after changing sources', async () => {
      let finishBlob!: (response: Response) => void
      const blobResponse = new Promise<Response>((resolve) => {
         finishBlob = resolve
      })
      const fetchMock = vi.fn((url: string) => {
         if (url.includes('source=all')) return blobResponse
         if (url.includes('source=cloudinary'))
            return Promise.resolve(
               Response.json({
                  assets: [
                     {
                        ...asset,
                        id: 'cloud-1',
                        name: 'cloud.png',
                        provider: 'cloudinary',
                     },
                  ],
                  nextCursor: null,
               })
            )
         return Promise.reject(new Error(`Unexpected request: ${url}`))
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            expect.stringContaining('source=all'),
            { cache: 'no-store' }
         )
      })
      await userEvent
         .setup()
         .selectOptions(
            screen.getByRole('combobox', { name: 'منبع' }),
            'cloudinary'
         )
      expect(
         await screen.findByRole('button', { name: 'جزئیات cloud.png' })
      ).toBeInTheDocument()
      await act(async () => {
         finishBlob(
            Response.json({
               assets: [asset],
               nextCursor: null,
               sources: ['blob', 'cloudinary'],
               total: 1,
            })
         )
         await blobResponse
      })
      expect(
         screen.getByRole('button', { name: 'جزئیات cloud.png' })
      ).toBeInTheDocument()
      expect(
         screen.queryByRole('button', { name: 'جزئیات test.png' })
      ).toBeNull()
   })

   it('refreshes the Cloudinary library only after signed registration succeeds', async () => {
      const cloud = {
         ...asset,
         id: 'cloud-1',
         provider: 'cloudinary',
         name: 'cloud.png',
         url: 'https://res.cloudinary.com/demo/image/upload/v1/cloud.png',
      }
      let registered = false
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (url === '/api/admin/uploads/sources')
            return Promise.resolve(
               Response.json({ blob: true, cloudinary: true })
            )
         if (url === '/api/admin/media/register' && init?.method === 'POST') {
            registered = true
            return Promise.resolve(Response.json({ url: cloud.url }))
         }
         if (url.includes('source=cloudinary'))
            return Promise.resolve(
               Response.json({
                  assets: registered ? [cloud] : [],
                  nextCursor: null,
                  sources: ['blob', 'cloudinary'],
                  total: registered ? 1 : 0,
               })
            )
         return Promise.resolve(
            Response.json({
               assets: [],
               nextCursor: null,
               sources: ['blob', 'cloudinary'],
               total: 0,
            })
         )
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      await screen.findByRole('option', { name: 'Cloudinary' })
      await userEvent
         .setup()
         .selectOptions(
            screen.getByRole('combobox', { name: 'منبع' }),
            'cloudinary'
         )
      await waitFor(() =>
         expect(
            screen.getByRole('button', { name: 'آپلود چندفایلی Cloudinary' })
         ).toBeEnabled()
      )
      const opened = widgetState.opens
      await userEvent
         .setup()
         .click(screen.getByRole('button', { name: 'بارگذاری فایل' }))
      expect(widgetState.opens).toBe(opened + 1)
      act(() => {
         void widgetStateSuccessAll({
            info: {
               public_id: 'avalunashop/cloud',
               version: 1,
               signature: 'a'.repeat(40),
            },
         })
      })
      expect(
         await screen.findByRole('button', { name: 'جزئیات cloud.png' })
      ).toBeInTheDocument()
      expect(fetchMock).toHaveBeenCalledWith(
         '/api/admin/media/register',
         expect.objectContaining({ method: 'POST' })
      )
      expect(
         screen.queryByRole('button', { name: 'آپلود چندفایلی' })
      ).toBeNull()
   })

   it('does not show errors from a previous filter after a newer result succeeds', async () => {
      let failPrevious!: (reason: Error) => void
      const previous = new Promise<Response>((_resolve, reject) => {
         failPrevious = reject
      })
      const fetchMock = vi.fn((url: string) => {
         if (url.includes('usage=unused')) return previous
         return Promise.resolve(
            Response.json({
               assets: [asset],
               nextCursor: null,
               sources: ['blob'],
               total: 1,
            })
         )
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      const user = userEvent.setup()
      await screen.findByRole('button', { name: 'جزئیات test.png' })
      await user.selectOptions(
         screen.getByRole('combobox', { name: 'وضعیت استفاده' }),
         'unused'
      )
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            expect.stringContaining('usage=unused'),
            { cache: 'no-store' }
         )
      })
      await user.selectOptions(
         screen.getByRole('combobox', { name: 'وضعیت استفاده' }),
         ''
      )
      expect(
         await screen.findByRole('button', { name: 'جزئیات test.png' })
      ).toBeInTheDocument()
      await act(async () => {
         failPrevious(new Error('stale outage'))
         await expect(previous).rejects.toThrow('stale outage')
      })
      expect(screen.queryByText('stale outage')).toBeNull()
      expect(
         screen.getByRole('button', { name: 'جزئیات test.png' })
      ).toBeInTheDocument()
   })

   it('does not reopen an obsolete details request after the sheet is closed', async () => {
      let finishFirst!: (response: Response) => void
      const firstResponse = new Promise<Response>((resolve) => {
         finishFirst = resolve
      })
      const other = { ...asset, id: 'media-2', name: 'other.png' }
      const fetchMock = vi.fn((url: string) => {
         if (url.includes('/api/admin/media?'))
            return Promise.resolve(
               Response.json({ assets: [asset, other], nextCursor: null })
            )
         if (url === '/api/admin/media/media-1') return firstResponse
         if (url === '/api/admin/media/media-2')
            return Promise.resolve(Response.json({ asset: other, usage: [] }))
         return Promise.reject(new Error(`Unexpected request: ${url}`))
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      const user = userEvent.setup()
      await user.click(
         await screen.findByRole('button', { name: 'جزئیات test.png' })
      )
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('button', { name: 'جزئیات other.png' }))
      expect(await screen.findByRole('textbox', { name: 'نام' })).toHaveValue(
         'other.png'
      )
      await act(async () => {
         finishFirst(Response.json({ asset, usage: [] }))
         await firstResponse
      })
      expect(screen.getByRole('textbox', { name: 'نام' })).toHaveValue(
         'other.png'
      )
   })

   it('clears hidden selections when filters change', async () => {
      const fetchMock = vi.fn((_url: string) =>
         Promise.resolve(
            Response.json({
               assets: [asset],
               nextCursor: null,
               sources: ['blob'],
               total: 1,
            })
         )
      )
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      const user = userEvent.setup()
      await user.click(
         await screen.findByRole('checkbox', { name: 'انتخاب test.png' })
      )
      expect(
         screen.getByRole('button', { name: 'حذف نرم' })
      ).toBeInTheDocument()
      await user.selectOptions(
         screen.getByRole('combobox', { name: 'وضعیت استفاده' }),
         'unused'
      )
      expect(screen.queryByRole('button', { name: 'حذف نرم' })).toBeNull()
      expect(screen.queryByText('1 مورد انتخاب شده')).toBeNull()
      expect(fetchMock).not.toHaveBeenCalledWith(
         '/api/admin/media/bulk',
         expect.anything()
      )
   })

   it('confirms bulk deletion in the app dialog before making the request', async () => {
      const fetchMock = vi.fn((url: string) => {
         if (url.startsWith('/api/admin/media?'))
            return Promise.resolve(
               Response.json({ assets: [asset], nextCursor: null })
            )
         if (url === '/api/admin/media/bulk')
            return Promise.resolve(Response.json({}))
         return Promise.reject(new Error(`Unexpected request: ${url}`))
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      const user = userEvent.setup()
      await user.click(
         await screen.findByRole('checkbox', { name: 'انتخاب test.png' })
      )
      await user.click(screen.getByRole('button', { name: 'حذف نرم' }))
      expect(fetchMock).not.toHaveBeenCalledWith(
         '/api/admin/media/bulk',
         expect.anything()
      )
      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveTextContent('حذف نرم 1 رسانه انجام شود؟')
      await user.click(within(dialog).getByRole('button', { name: 'انصراف' }))
      expect(fetchMock).not.toHaveBeenCalledWith(
         '/api/admin/media/bulk',
         expect.anything()
      )
      await user.click(screen.getByRole('button', { name: 'حذف نرم' }))
      await user.click(
         within(screen.getByRole('dialog')).getByRole('button', {
            name: 'حذف نرم',
         })
      )
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/media/bulk',
            expect.objectContaining({ method: 'POST' })
         )
      })
   })

   it('reports a failed media source read without exposing write actions', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn().mockResolvedValue(Response.json({}, { status: 503 }))
      )
      render(<MediaLibrary canWrite={false} canDelete={false} />)
      await waitFor(() =>
         expect(
            screen.getByText('بارگذاری کتابخانه رسانه ناموفق بود.')
         ).toBeInTheDocument()
      )
   })

   it('hard-deletes an in-use file only after the explicit checkbox', async () => {
      const blogAsset = {
         ...asset,
         usage: [
            {
               kind: 'blog',
               id: 'post-1',
               label: 'نوشتهٔ یک',
               href: '/admin/blogs/post-1',
            },
         ],
      }
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
         if (url.startsWith('/api/admin/media?'))
            return Promise.resolve(
               Response.json({
                  assets: [blogAsset],
                  nextCursor: null,
                  sources: ['blob'],
                  total: 1,
               })
            )
         if (url === '/api/admin/media/media-1')
            return Promise.resolve(
               Response.json({ asset: blogAsset, usage: blogAsset.usage })
            )
         if (url.includes('mode=hard') && init?.method === 'DELETE')
            return Promise.resolve(
               Response.json({ hardDeleted: true, providerStatus: 'deleted' })
            )
         return Promise.reject(new Error(`Unexpected request: ${url}`))
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<MediaLibrary canWrite canDelete />)
      const user = userEvent.setup()
      await user.click(
         await screen.findByRole('button', { name: 'جزئیات test.png' })
      )
      await user.click(
         await screen.findByRole('button', { name: 'حذف سخت از سرویس' })
      )
      const dialog = screen.getByRole('dialog', {
         name: /حذف سخت «test.png»/,
      })
      expect(
         within(dialog).getByRole('link', { name: /وبلاگ: نوشتهٔ یک/ })
      ).toHaveAttribute('href', '/admin/blogs/post-1')
      const confirm = within(dialog).getByRole('button', { name: 'حذف سخت' })
      expect(confirm).toBeDisabled()
      expect(fetchMock).not.toHaveBeenCalledWith(
         expect.stringContaining('mode=hard'),
         expect.anything()
      )
      await user.click(
         within(dialog).getByRole('checkbox', {
            name: 'با وجود استفاده حذف شود',
         })
      )
      expect(confirm).toBeEnabled()
      await user.click(confirm)
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/media/media-1?mode=hard&confirmInUse=1',
            { method: 'DELETE' }
         )
      })
      expect(
         await screen.findByText('فایل برای همیشه از سرویس حذف شد.')
      ).toBeInTheDocument()
      expect(
         screen.queryByRole('button', { name: 'جزئیات test.png' })
      ).toBeNull()
   })
})
