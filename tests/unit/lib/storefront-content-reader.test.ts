import { defaultContent } from '@/lib/content-schema'
import {
   getStorefrontContent,
   readContentDocument,
} from '@/lib/storefront-content'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
const rowFor = (doc: unknown, extra: Record<string, unknown> = {}) => ({
   kind: 'Setting',
   isActive: true,
   value: JSON.stringify(doc),
   ...extra,
})
beforeEach(() => vi.clearAllMocks())
it('reads a valid owner-managed document', async () => {
   const document = { revision: 'r1', content: defaultContent }
   prismaMock.appSetting.findUnique.mockResolvedValue(rowFor(document))
   expect(await readContentDocument()).toEqual(document)
})
it('uses null as the safe parse fallback for an empty persisted value', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue({
      kind: 'Setting',
      isActive: true,
      value: null,
   })
   await expect(readContentDocument()).rejects.toThrow()
})
it('uses a fresh disabled default for missing settings and rejects inactive/secret rows', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   expect(await readContentDocument()).toMatchObject({
      revision: 'initial',
      content: defaultContent,
   })
   prismaMock.appSetting.findUnique.mockResolvedValue(
      rowFor({ revision: 'r1', content: defaultContent }, { isActive: false })
   )
   await expect(readContentDocument()).rejects.toThrow(
      'INVALID_CONTENT_DOCUMENT'
   )
   prismaMock.appSetting.findUnique.mockResolvedValue(
      rowFor({ revision: 'r1', content: defaultContent }, { kind: 'Secret' })
   )
   await expect(readContentDocument()).rejects.toThrow(
      'INVALID_CONTENT_DOCUMENT'
   )
})
it('falls back safely when persisted JSON is malformed or schema-invalid', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue({
      kind: 'Setting',
      isActive: true,
      value: 'not-json',
   })
   expect(await getStorefrontContent()).toMatchObject({
      revision: 'initial',
      content: defaultContent,
   })
   prismaMock.appSetting.findUnique.mockResolvedValue(
      rowFor({ revision: 'r1', content: { unexpected: true } })
   )
   expect(await getStorefrontContent()).toMatchObject({
      revision: 'initial',
      content: defaultContent,
   })
})
