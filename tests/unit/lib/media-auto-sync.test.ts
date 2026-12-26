import { saveMediaAsset } from '@/lib/media-assets'
import {
   MEDIA_AUTO_SYNC_INTERVAL_MS,
   autoSyncMediaProviders,
   resetMediaAutoSyncForTests,
} from '@/lib/media-auto-sync'
import {
   configuredMediaProviders,
   listProviderMedia,
} from '@/lib/media-provider'

vi.mock('@/lib/media-assets', () => ({ saveMediaAsset: vi.fn() }))
vi.mock('@/lib/media-provider', () => ({
   configuredMediaProviders: vi.fn(),
   listProviderMedia: vi.fn(),
}))

const NOW = Date.parse('2026-12-26T09:00:00.000Z')

const providerAsset = {
   provider: 'Blob' as const,
   url: 'https://store1.public.blob.vercel-storage.com/avalunashop/cover.webp',
   pathname: 'avalunashop/cover.webp',
   name: 'cover.webp',
   mime: 'image/webp',
   bytes: 852_000,
   width: null,
   height: null,
   createdAt: new Date('2026-12-26T08:00:00.000Z'),
}

beforeEach(() => {
   vi.spyOn(console, 'error').mockImplementation(() => {
      /* Expected provider failures are asserted via the result, not logs. */
   })
   resetMediaAutoSyncForTests()
   vi.mocked(configuredMediaProviders).mockReset()
   vi.mocked(listProviderMedia).mockReset()
   vi.mocked(saveMediaAsset).mockReset()
   vi.mocked(saveMediaAsset).mockResolvedValue({} as never)
})

afterEach(() => {
   vi.restoreAllMocks()
})

describe('autoSyncMediaProviders', () => {
   it('imports provider files on first load so an empty index still lists them', async () => {
      vi.mocked(configuredMediaProviders).mockResolvedValue(['Blob'])
      vi.mocked(listProviderMedia).mockResolvedValue({
         assets: [providerAsset],
         nextCursor: null,
      })

      const result = await autoSyncMediaProviders('owner-1', NOW)

      expect(result).toEqual({
         status: 'synced',
         lastSyncedAt: new Date(NOW).toISOString(),
         imported: 1,
      })
      expect(saveMediaAsset).toHaveBeenCalledWith(
         { ...providerAsset, uploadedBy: 'owner-1' },
         'owner-1'
      )
   })

   it('follows provider pagination', async () => {
      vi.mocked(configuredMediaProviders).mockResolvedValue(['Blob'])
      vi.mocked(listProviderMedia)
         .mockResolvedValueOnce({
            assets: [providerAsset],
            nextCursor: 'page-2',
         })
         .mockResolvedValueOnce({ assets: [providerAsset], nextCursor: null })

      const result = await autoSyncMediaProviders('owner-1', NOW)

      expect(result.imported).toBe(2)
      expect(listProviderMedia).toHaveBeenCalledWith('Blob', 'page-2')
   })

   it('throttles repeat listings inside the interval, then syncs again', async () => {
      vi.mocked(configuredMediaProviders).mockResolvedValue(['Blob'])
      vi.mocked(listProviderMedia).mockResolvedValue({
         assets: [],
         nextCursor: null,
      })

      await autoSyncMediaProviders('owner-1', NOW)
      const skipped = await autoSyncMediaProviders('owner-1', NOW + 60_000)
      expect(skipped.status).toBe('skipped')
      expect(skipped.lastSyncedAt).toBe(new Date(NOW).toISOString())
      expect(listProviderMedia).toHaveBeenCalledTimes(1)

      const again = await autoSyncMediaProviders(
         'owner-1',
         NOW + MEDIA_AUTO_SYNC_INTERVAL_MS
      )
      expect(again.status).toBe('synced')
      expect(listProviderMedia).toHaveBeenCalledTimes(2)
   })

   it('shares one in-flight sync between concurrent listings', async () => {
      vi.mocked(configuredMediaProviders).mockResolvedValue(['Blob'])
      let release!: (page: { assets: never[]; nextCursor: null }) => void
      vi.mocked(listProviderMedia).mockReturnValue(
         new Promise((resolve) => {
            release = (page) => {
               resolve(page)
            }
         })
      )

      const first = autoSyncMediaProviders('owner-1', NOW)
      const second = autoSyncMediaProviders('owner-1', NOW)
      await vi.waitFor(() => {
         expect(listProviderMedia).toHaveBeenCalled()
      })
      release({ assets: [], nextCursor: null })

      await expect(first).resolves.toMatchObject({ status: 'synced' })
      await expect(second).resolves.toMatchObject({ status: 'synced' })
      expect(listProviderMedia).toHaveBeenCalledTimes(1)
   })

   it('reports provider failure without throwing and throttles the retry', async () => {
      vi.mocked(configuredMediaProviders).mockResolvedValue(['Blob'])
      vi.mocked(listProviderMedia).mockRejectedValue(new Error('blob down'))

      const failed = await autoSyncMediaProviders('owner-1', NOW)
      expect(failed).toEqual({
         status: 'failed',
         lastSyncedAt: null,
         imported: 0,
      })

      const retry = await autoSyncMediaProviders('owner-1', NOW + 1000)
      expect(retry.status).toBe('skipped')
      expect(listProviderMedia).toHaveBeenCalledTimes(1)
   })

   it('still imports the healthy provider when the other fails', async () => {
      vi.mocked(configuredMediaProviders).mockResolvedValue([
         'Blob',
         'Cloudinary',
      ])
      vi.mocked(listProviderMedia).mockImplementation((provider) =>
         provider === 'Blob'
            ? Promise.resolve({ assets: [providerAsset], nextCursor: null })
            : Promise.reject(new Error('cloudinary down'))
      )

      const result = await autoSyncMediaProviders('owner-1', NOW)

      expect(result.status).toBe('failed')
      expect(result.imported).toBe(1)
      expect(saveMediaAsset).toHaveBeenCalledTimes(1)
   })

   it('is a no-op when no provider is configured', async () => {
      vi.mocked(configuredMediaProviders).mockResolvedValue([])

      const result = await autoSyncMediaProviders('owner-1', NOW)

      expect(result.status).toBe('unconfigured')
      expect(listProviderMedia).not.toHaveBeenCalled()
   })
})
