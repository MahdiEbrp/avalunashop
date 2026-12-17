import { PUT } from '@/app/api/admin/settings/shortcuts/route'
import {
   getHomeShortcutSettings,
   readHomeShortcutSettings,
} from '@/lib/home-shortcut-settings'
import {
   type ShortcutSetting,
   buildHomeShortcuts,
   shortcutSettingsSchema,
} from '@/lib/home-shortcuts'

import { revalidatePath } from '../support/cache'
import { prismaMock } from '../support/db'

const permission = vi.hoisted(() => ({
   actor: null as null | { id: string; roles: string[] },
}))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))
vi.mock('@/lib/require-permission', () => ({
   adminActor: () => Promise.resolve(permission.actor),
   forbidden: () => new Response('Forbidden', { status: 403 }),
}))

const config: ShortcutSetting[] = [
   { categoryId: 'a', icon: 'gift', visible: true, sortOrder: 2 },
]
const root = (id: string, sortOrder = 0) => ({
   id,
   title: id,
   image: '/category.png',
   parentId: null,
   sortOrder,
   productCount: 1,
})

beforeEach(() => {
   permission.actor = { id: 'owner', roles: ['owner'] }
})

it('keeps real roots, applies hidden/order/icon overrides, leaves category artwork unchanged, and ignores stale settings', () => {
   const categories = [
      root('a'),
      root('b', 1),
      { ...root('child'), parentId: 'a' },
      { ...root('empty'), productCount: 0 },
   ]
   const settings: ShortcutSetting[] = [
      ...config,
      { categoryId: 'b', visible: false, icon: null, sortOrder: 0 },
      { categoryId: 'stale', visible: true, icon: 'phone', sortOrder: 0 },
   ]
   expect(buildHomeShortcuts(categories, settings)).toEqual([
      {
         id: 'a',
         label: 'a',
         href: '/products?category=a',
         image: '/category.png',
         icon: 'gift',
      },
   ])
   expect(categories[0].image).toBe('/category.png')
})

it('preserves inherited order and artwork on ties and fills the ten-item limit after filtering hidden roots', () => {
   const categories = Array.from({ length: 13 }, (_, index) =>
      root(String(index))
   )
   const items = buildHomeShortcuts(categories, [
      { categoryId: '0', visible: false, icon: null, sortOrder: 0 },
   ])
   expect(items).toHaveLength(10)
   expect(items.map((item) => item.id)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
   ])
   expect(items[0]).toMatchObject({ image: '/category.png', icon: undefined })
   expect(
      buildHomeShortcuts([root('a', 20), root('b', 1)], config).map(
         (item) => item.id
      )
   ).toEqual(['b', 'a'])
})

it.each(
   [
      [{ ...config[0], icon: '__proto__' }],
      [config[0], config[0]],
      [{ ...config[0], sortOrder: -1 }],
      [{ ...config[0], sortOrder: 0.5 }],
      [{ ...config[0], sortOrder: 100_001 }],
      [{ ...config[0], href: 'https://evil.example' }],
      Array.from({ length: 201 }, (_, i) => ({
         ...config[0],
         categoryId: String(i),
      })),
   ].map((input) => ({ input }))
)('rejects invalid or duplicate settings %#', ({ input }) => {
   expect(shortcutSettingsSchema.safeParse(input).success).toBe(false)
})

it('reads a validated active non-secret setting', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue({
      isActive: true,
      kind: 'Setting',
      value: JSON.stringify(config),
   })
   expect(await readHomeShortcutSettings()).toEqual(config)
})

it.each([null, { isActive: false }])(
   'inherits defaults without an active row %#',
   async (row) => {
      prismaMock.appSetting.findUnique.mockResolvedValue(row)
      expect(await readHomeShortcutSettings()).toEqual([])
   }
)

it.each([
   { isActive: true, kind: 'Secret', value: 'never expose' },
   { isActive: true, kind: 'Setting', value: null },
   { isActive: true, kind: 'Setting', value: '{broken' },
])(
   'fails closed for admin but falls back for storefront on invalid storage %#',
   async (row) => {
      prismaMock.appSetting.findUnique.mockResolvedValue(row)
      await expect(readHomeShortcutSettings()).rejects.toThrow()
      expect(await getHomeShortcutSettings()).toEqual([])
   }
)

it('falls back for storefront on database failure', async () => {
   prismaMock.appSetting.findUnique.mockRejectedValue(new Error('offline'))
   expect(await getHomeShortcutSettings()).toEqual([])
})

function request(body: string) {
   return new Request('https://shop.test/api/admin/settings/shortcuts', {
      method: 'PUT',
      body,
   })
}

it.each([null, { id: 'admin', roles: ['admin'] }])(
   'denies non-owner writes before reading or writing settings %#',
   async (actor) => {
      permission.actor = actor
      expect(await putStatus(JSON.stringify(config))).toBe(403)
      expect(prismaMock.appSetting.upsert).not.toHaveBeenCalled()
   }
)

it('persists validated owner overrides and invalidates homepage and editor', async () => {
   prismaMock.category.findMany.mockResolvedValue([{ id: 'a' }])
   expect(await putStatus(JSON.stringify(config))).toBe(200)
   expect(prismaMock.appSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
         update: expect.objectContaining({
            kind: 'Setting',
            value: JSON.stringify(config),
            updatedBy: 'owner',
            isSystem: true,
         }),
      })
   )
   expect(revalidatePath).toHaveBeenCalledWith('/')
   expect(revalidatePath).toHaveBeenCalledWith('/admin/settings/shortcuts')
})

it('resets with no overrides without requiring a category query', async () => {
   expect(await putStatus('[]')).toBe(200)
   expect(prismaMock.category.findMany).not.toHaveBeenCalled()
})

it('rejects missing, inactive or non-root category ids', async () => {
   prismaMock.category.findMany.mockResolvedValue([])
   expect(await putStatus(JSON.stringify(config))).toBe(400)
   expect(prismaMock.appSetting.upsert).not.toHaveBeenCalled()
})

it.each(['{broken', '[{}]'])(
   'rejects malformed settings: %s',
   async (input) => {
      expect(await putStatus(input)).toBe(400)
      expect(prismaMock.appSetting.upsert).not.toHaveBeenCalled()
   }
)

it('returns a generic save error on storage failure', async () => {
   prismaMock.appSetting.upsert.mockRejectedValue(
      new Error('database internals')
   )
   const response = await PUT(request('[]'))
   expect(response.status).toBe(500)
   expect(await response.json()).toMatchObject({
      message: 'SHORTCUT_SETTINGS_SAVE_FAILED',
   })
})

async function putStatus(body: string) {
   const response = await PUT(request(body))
   return response.status
}
