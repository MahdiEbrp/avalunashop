import { noop } from '../support/noop'
import { PUT } from '@/app/api/admin/settings/category-menu/route'
import { CATEGORY_MENU_KEY } from '@/lib/category-menu-settings'

import { prismaMock } from '../support/db'

const access = vi.hoisted<{ actor: null | { id: string; roles: string[] } }>(() => ({ actor: null }))
vi.mock('@/lib/prisma', () => import('../support/db').then((m) => m.prismaModule()))
vi.mock('next/cache', () => import('../support/cache'))
vi.mock('@/lib/require-permission', async (original) => ({ ...await original<typeof import('@/lib/require-permission')>(), adminActor: () => Promise.resolve(access.actor) }))
const statusOf = async (response: Promise<Response>) => { const resolved = await response; return resolved.status }
const request = (body: unknown) => new Request('https://shop.test/api/admin/settings/category-menu', { method: 'PUT', body: JSON.stringify(body) })
beforeEach(() => { access.actor = { id: 'owner', roles: ['owner'] } })

it('allows only owner mutations', async () => {
   access.actor = null
   expect(await statusOf(PUT(request([])))).toBe(403)
   access.actor = { id: 'staff', roles: ['admin'] }
   expect(await statusOf(PUT(request([])))).toBe(403)
   expect(prismaMock.appSetting.upsert).not.toHaveBeenCalled()
})

it('validates input and category identities before writing', async () => {
   expect(await statusOf(PUT(request([{ categoryId: 'missing', showInMenu: false, sortOrder: 0 }])))).toBe(400)
   expect(await statusOf(PUT(request([{ categoryId: 'a', showInMenu: 'no', sortOrder: 0 }])))).toBe(400)
   expect(await statusOf(PUT(new Request('https://shop.test', { method: 'PUT', body: '{' })))).toBe(400)
   expect(prismaMock.appSetting.upsert).not.toHaveBeenCalled()
})

it('persists menu-only flags, actor metadata and explicit empty resets', async () => {
   prismaMock.category.findMany.mockResolvedValue([{ id: 'child' }])
   const settings = [{ categoryId: 'child', showInMenu: false, sortOrder: 5 }]
   expect(await statusOf(PUT(request(settings)))).toBe(200)
   expect(prismaMock.appSetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key: CATEGORY_MENU_KEY }, update: expect.objectContaining({ value: JSON.stringify(settings), updatedBy: 'owner' }) }))
   expect(await statusOf(PUT(request([])))).toBe(200)
   expect(prismaMock.category.update).not.toHaveBeenCalled()
})

it('returns a generic failure without exposing database errors', async () => {
   const consoleSpy = vi.spyOn(console, 'error').mockImplementation(noop)
   prismaMock.appSetting.upsert.mockRejectedValue(new Error('private database failure'))
   const response = await PUT(request([]))
   expect(response.status).toBe(500)
   expect(await response.text()).not.toContain('private database failure')
   consoleSpy.mockRestore()
})
