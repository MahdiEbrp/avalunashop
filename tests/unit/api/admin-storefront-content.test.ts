import { GET, PUT } from '@/app/api/admin/settings/content/route'
import { defaultContent } from '@/lib/content-schema'
import { CONTENT_TAG, STOREFRONT_CONTENT_KEY } from '@/lib/storefront-content'
import { versionPageCopy } from '@/lib/version-page-copy'

import { revalidatePath, revalidateTag } from '../support/cache'
import { prismaMock } from '../support/db'

const gate = vi.hoisted(() => ({
   actor: null as null | { id: string; roles: string[] },
}))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))
vi.mock('@/lib/require-permission', async (original) => ({
   ...(await original<typeof import('@/lib/require-permission')>()),
   adminActor: () => Promise.resolve(gate.actor),
}))
const request = (body: unknown) =>
   new Request('https://shop.example/api/admin/settings/content', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
   })
beforeEach(() => {
   gate.actor = { id: 'owner-1', roles: ['owner'] }
   vi.clearAllMocks()
})
it('denies anonymous and non-owner actors for reads and writes', async () => {
   gate.actor = null
   const anonymousGet = await GET(new Request('https://shop.example'))
   const anonymousPut = await PUT(request({}))
   expect(anonymousGet.status).toBe(403)
   expect(anonymousPut.status).toBe(403)
   gate.actor = { id: 'admin-1', roles: ['admin'] }
   const staffGet = await GET(new Request('https://shop.example'))
   const staffPut = await PUT(request({}))
   expect(staffGet.status).toBe(403)
   expect(staffPut.status).toBe(403)
   expect(prismaMock.appSetting.create).not.toHaveBeenCalled()
})
it('returns the empty default when no content row exists', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   const res = await GET(new Request('https://shop.example'))
   expect(res.status).toBe(200)
   expect(await res.json()).toEqual({
      revision: 'initial',
      content: defaultContent,
   })
})
it('returns a generic error when the stored document cannot be parsed', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue({
      kind: 'Setting',
      isActive: true,
      value: 'broken-json',
   })
   const res = await GET(new Request('https://shop.example'))
   expect(res.status).toBe(500)
   expect(await res.json()).toEqual({ message: 'CONTENT_READ_FAILED' })
})
it('validates inputs and verifies referenced category identities before changes', async () => {
   const unsafe = {
      ...defaultContent,
      menus: {
         ...defaultContent.menus,
         header: [
            { ...defaultContent.menus.header[0], href: '//evil.example' },
         ],
      },
   }
   const unsafeResponse = await PUT(
      request({ revision: 'initial', content: unsafe })
   )
   expect(unsafeResponse.status).toBe(400)
   prismaMock.category.count.mockResolvedValue(0)
   const content = {
      ...defaultContent,
      categoryIcons: { 'missing-category': 'bag' as const },
   }
   const missingCategoryResponse = await PUT(
      request({ revision: 'initial', content })
   )
   expect(missingCategoryResponse.status).toBe(400)
   expect(prismaMock.$transaction).not.toHaveBeenCalled()
})
it('skips missing optional page values while calculating changed page ids', () => {
   const malformedContent = {
      ...defaultContent,
      pages: { about: undefined },
   } as unknown as typeof defaultContent
   const result = versionPageCopy(malformedContent, defaultContent)
   expect(result.changedPageIds).toEqual([])
   expect(result.content.pages).toEqual({ about: undefined })
})

it('rejects a null value encountered by the transactional revision check', async () => {
   const validRead = {
      key: STOREFRONT_CONTENT_KEY,
      value: JSON.stringify({ revision: 'r1', content: defaultContent }),
      kind: 'Setting',
      isActive: true,
   }
   const nullTransactionValue = { ...validRead, value: null }
   prismaMock.appSetting.findUnique
      .mockResolvedValueOnce(validRead)
      .mockResolvedValueOnce(nullTransactionValue)
   const response = await PUT(
      request({ revision: 'r1', content: defaultContent })
   )
   expect(response.status).toBe(400)
   expect(await response.json()).toEqual({ message: 'INVALID_CONTENT' })
   expect(prismaMock.appSetting.updateMany).not.toHaveBeenCalled()
})

it('handles null legacy setting values as invalid and maps database unique conflicts', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue({
      key: STOREFRONT_CONTENT_KEY,
      value: null,
      kind: 'Setting',
      isActive: true,
   })
   const invalid = await PUT(
      request({ revision: 'initial', content: defaultContent })
   )
   expect(invalid.status).toBe(400)
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.appSetting.create.mockRejectedValue(
      Object.assign(new Error('duplicate'), { code: 'P2002' })
   )
   const conflict = await PUT(
      request({ revision: 'initial', content: defaultContent })
   )
   expect(conflict.status).toBe(409)
})
it('creates an initial owner-managed document, audits it, and invalidates storefront cache', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   const res = await PUT(
      request({ revision: 'initial', content: defaultContent })
   )
   expect(res.status).toBe(200)
   const body = (await res.json()) as { revision: string; content: unknown }
   expect(body.revision).not.toBe('initial')
   expect(body.content).toEqual(defaultContent)
   expect(prismaMock.appSetting.create).toHaveBeenCalledWith(
      expect.objectContaining({
         data: expect.objectContaining({
            key: STOREFRONT_CONTENT_KEY,
            updatedBy: 'owner-1',
            kind: 'Setting',
         }),
      })
   )
   expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
         data: expect.objectContaining({
            action: 'CONTENT_UPDATE',
            entityId: STOREFRONT_CONTENT_KEY,
            actorId: 'owner-1',
         }),
      })
   )
   expect(revalidateTag).toHaveBeenCalledWith(CONTENT_TAG, { expire: 0 })
   expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
})
it('sets page revision dates on the server and audits which legal copy changed', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   const content = {
      ...defaultContent,
      pages: {
         about: {
            title: 'درباره فروشگاه',
            intro: 'معرفی',
            updatedAt: '2000-01-01T00:00:00.000Z',
            sections: [
               {
                  id: 'section-1',
                  heading: 'داستان',
                  body: 'متن امن',
                  group: '',
               },
            ],
         },
      },
   }
   const response = await PUT(request({ revision: 'initial', content }))
   expect(response.status).toBe(200)
   const document = (await response.json()) as {
      content: {
         pages: { about: { updatedAt: string | null } }
      }
   }
   expect(document.content.pages.about.updatedAt).not.toBe(
      content.pages.about.updatedAt
   )
   expect(
      new Date(document.content.pages.about.updatedAt ?? '').getTime()
   ).toBeGreaterThan(Date.parse('2001-01-01T00:00:00.000Z'))
   expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
         data: expect.objectContaining({
            metadata: expect.objectContaining({ changedPageIds: ['about'] }),
         }),
      })
   )
})

it('preserves the server edit date when saved page copy is unchanged', async () => {
   const previousPage = {
      title: 'درباره فروشگاه',
      intro: 'معرفی',
      updatedAt: '2024-04-10T12:00:00.000Z',
      sections: [
         { id: 'section-1', heading: 'داستان', body: 'متن امن', group: '' },
      ],
   }
   const content = { ...defaultContent, pages: { about: previousPage } }
   const row = {
      key: STOREFRONT_CONTENT_KEY,
      value: JSON.stringify({ revision: 'r1', content }),
      kind: 'Setting',
      isActive: true,
   }
   prismaMock.appSetting.findUnique.mockResolvedValue(row)
   prismaMock.appSetting.updateMany.mockResolvedValue({ count: 1 })
   const response = await PUT(
      request({
         revision: 'r1',
         content: {
            ...content,
            pages: {
               about: {
                  ...previousPage,
                  updatedAt: '2000-01-01T00:00:00.000Z',
               },
            },
         },
      })
   )
   expect(response.status).toBe(200)
   const body = (await response.json()) as {
      content: { pages: { about: { updatedAt: string | null } } }
   }
   expect(body.content.pages.about.updatedAt).toBe(previousPage.updatedAt)
   expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
         data: expect.objectContaining({
            metadata: expect.objectContaining({ changedPageIds: [] }),
         }),
      })
   )
})

it('uses compare-and-swap revision checks to reject stale edits', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue({
      key: STOREFRONT_CONTENT_KEY,
      value: JSON.stringify({
         revision: 'server-revision',
         content: defaultContent,
      }),
      kind: 'Setting',
      isActive: true,
   })
   const staleResponse = await PUT(
      request({ revision: 'stale-revision', content: defaultContent })
   )
   expect(staleResponse.status).toBe(409)
   expect(prismaMock.appSetting.updateMany).not.toHaveBeenCalled()
   expect(prismaMock.auditLog.create).not.toHaveBeenCalled()
})
it('writes updates atomically and rejects lost compare-and-swap races', async () => {
   const row = {
      key: STOREFRONT_CONTENT_KEY,
      value: JSON.stringify({ revision: 'r1', content: defaultContent }),
      kind: 'Setting',
      isActive: true,
   }
   prismaMock.appSetting.findUnique.mockResolvedValue(row)
   prismaMock.appSetting.updateMany.mockResolvedValue({ count: 1 })
   const res = await PUT(request({ revision: 'r1', content: defaultContent }))
   expect(res.status).toBe(200)
   expect(prismaMock.appSetting.updateMany).toHaveBeenCalled()
   expect(prismaMock.auditLog.create).toHaveBeenCalled()
   vi.clearAllMocks()
   prismaMock.appSetting.findUnique.mockResolvedValue(row)
   prismaMock.appSetting.updateMany.mockResolvedValue({ count: 0 })
   const raceResponse = await PUT(
      request({ revision: 'r1', content: defaultContent })
   )
   expect(raceResponse.status).toBe(409)
   expect(prismaMock.auditLog.create).not.toHaveBeenCalled()
})
it('rolls back a setting write when audit fails', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.auditLog.create.mockRejectedValue(new Error('audit unavailable'))
   const failedResponse = await PUT(
      request({ revision: 'initial', content: defaultContent })
   )
   expect(failedResponse.status).toBe(500)
})
