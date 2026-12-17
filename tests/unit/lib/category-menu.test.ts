import { revalidateTag } from 'next/cache'
import { applyCategoryMenu, categoryMenuSchema } from '@/lib/category-menu'
import { getCategoryMenuSettings, readCategoryMenuSettings } from '@/lib/category-menu-settings'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () => import('../support/db').then((m) => m.prismaModule()))
const node = (id: string, sortOrder: number, children: ReturnType<typeof leaf>[] = []) => ({ id, title: id, parentId: null, sortOrder, productCount: 1, children })
const leaf = (id: string) => ({ id, title: id, parentId: 'root', sortOrder: 0, productCount: 1, children: [] })

it('prunes hidden branches only in menus, retaining source counts and id eligibility', () => {
   const tree = [node('root', 0, [leaf('child')]), node('other', 1)]
   const result = applyCategoryMenu(tree, [{ categoryId: 'root', showInMenu: false, sortOrder: 0 }])
   expect(result.map((row) => row.id)).toEqual(['other'])
   expect(tree[0].children.at(0)?.id).toBe('child')
   expect(tree[0].productCount).toBe(1)
   expect(applyCategoryMenu(tree, [{ categoryId: 'child', showInMenu: false, sortOrder: 0 }])[0].children).toEqual([])
   expect(applyCategoryMenu(tree, [{ categoryId: 'other', showInMenu: true, sortOrder: 0 }, { categoryId: 'root', showInMenu: true, sortOrder: 5 }]).map((row) => row.id)).toEqual(['other', 'root'])
})

it('validates strict settings, duplicates, ranges and reset', () => {
   const valid = { categoryId: 'a', showInMenu: false, sortOrder: 1 }
   expect(categoryMenuSchema.parse([])).toEqual([])
   for (const input of [[valid, valid], [{ ...valid, extra: true }], [{ ...valid, sortOrder: -1 }], [{ ...valid, sortOrder: 0.5 }], [{ ...valid, showInMenu: 'false' }]]) expect(categoryMenuSchema.safeParse(input).success).toBe(false)
})

it('reads defaults and valid settings, refuses corruption for admin but keeps navigation available', async () => {
   expect(await readCategoryMenuSettings()).toEqual([])
   prismaMock.appSetting.findUnique.mockResolvedValue({ isActive: false })
   expect(await readCategoryMenuSettings()).toEqual([])
   prismaMock.appSetting.findUnique.mockResolvedValue({ isActive: true, kind: 'Secret', value: '[]' })
   await expect(readCategoryMenuSettings()).rejects.toThrow('INVALID_MENU_SETTINGS_KIND')
   prismaMock.appSetting.findUnique.mockResolvedValue({ isActive: true, kind: 'Setting', value: null })
   expect(await getCategoryMenuSettings()).toEqual([])
   revalidateTag('category-menu', { expire: 0 })
   prismaMock.appSetting.findUnique.mockResolvedValue({ isActive: true, kind: 'Setting', value: '[]' })
   expect(await getCategoryMenuSettings()).toEqual([])
   revalidateTag('category-menu', { expire: 0 })
   prismaMock.appSetting.findUnique.mockRejectedValue(new Error('offline'))
   expect(await getCategoryMenuSettings()).toEqual([])
})


it('caches menu reads until the dedicated tag is invalidated', async () => {
   prismaMock.appSetting.findUnique.mockResolvedValue({ isActive: true, kind: 'Setting', value: '[]' })
   expect(await getCategoryMenuSettings()).toEqual([])
   expect(await getCategoryMenuSettings()).toEqual([])
   expect(prismaMock.appSetting.findUnique).toHaveBeenCalledTimes(1)
   revalidateTag('category-menu', { expire: 0 })
   expect(await getCategoryMenuSettings()).toEqual([])
   expect(prismaMock.appSetting.findUnique).toHaveBeenCalledTimes(2)
})
