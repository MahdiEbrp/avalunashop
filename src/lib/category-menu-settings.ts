import { categoryMenuSchema } from '@/lib/category-menu'
import prisma from '@/lib/prisma'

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

export async function getCategoryMenuSettings() {
   try {
      return await readCategoryMenuSettings()
   } catch {
      return []
   }
}
