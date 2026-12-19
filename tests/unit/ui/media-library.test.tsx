import { MediaLibrary } from '@/app/admin/(dashboard)/media/media-library'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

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
         if (url === '/api/admin/media')
            return Promise.resolve(Response.json({ sources: ['blob'] }))
         if (url.startsWith('/api/admin/media?'))
            return Promise.resolve(
               Response.json({ assets: [asset], nextCursor: null })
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
      expect(screen.queryByRole('button', { name: 'حذف نرم رسانه' })).toBeNull()
      await userEvent
         .setup()
         .click(screen.getByRole('button', { name: 'جزئیات test.png' }))
      expect(
         await screen.findByRole('dialog', { name: 'جزئیات رسانه' })
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /کالا/ })).toHaveAttribute(
         'href',
         '/admin/products/p1'
      )
      expect(screen.getByLabelText('متن جایگزین')).toBeDisabled()
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/media/media-1', {
         cache: 'no-store',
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
            screen.getByText('دریافت منابع رسانه ناموفق بود.')
         ).toBeInTheDocument()
      )
   })
})
