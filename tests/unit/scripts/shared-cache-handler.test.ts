import Handler from '@/../scripts/shared-cache-handler.mjs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'


it('shares values and tag eviction across independent handler instances, including binary data', async () => {
   const directory = await mkdtemp(path.join(tmpdir(), 'phase1-cache-'))
   vi.stubEnv('NEXT_SHARED_CACHE_DIR', directory)
   try {
      const a = new Handler()
      const b = new Handler()
      expect(await a.get('missing')).toBeNull()
      const value = { kind: 'FETCH', data: Buffer.from('payload') }
      await a.set('../untrusted/key', value, { tags: ['catalog'] })
      const shared = await b.get('../untrusted/key')
      expect(shared?.value).toEqual(value)
      await b.revalidateTag('catalog')
      expect(await a.get('../untrusted/key')).toBeNull()
      await a.set('other', value)
      await b.revalidateTag(['layout', 'category-menu'])
      expect(await a.get('other', { softTags: ['layout'] })).toBeNull()
      const untagged = await b.get('other')
      expect(untagged?.value).toEqual(value)
   } finally {
      vi.unstubAllEnvs()
      await rm(directory, { recursive: true, force: true })
   }
})
