import { categoryMenuSchema } from '@/lib/category-menu'
import prisma from '@/lib/prisma'
import { unstable_cache } from 'next/cache'

export const CATEGORY_MENU_KEY = 'storefront-category-menu'

export async function readCategoryMenuSettings() {
   const row = await prisma.appSetting.findUnique({
      where: { key: CATEGORY_MENU_KEY },
      select: { value: true, kind: true, isActive: true },
   })
   if (!row?.isActive) return []
   if (row.kind !== 'Setting') throw new Error('INVALID_MENU_SETTINGS_KIND')
   return categoryMenuSchema.parse(JSON.parse(row.value ?? 'null'))
}

async function loadCategoryMenuSettings() {
   try {
      return await readCategoryMenuSettings()
   } catch {
      return []
   }
}

export const getCategoryMenuSettings = unstable_cache(
   loadCategoryMenuSettings,
   ['category-menu-v1'],
   { revalidate: 60, tags: ['category-menu'] }
)
