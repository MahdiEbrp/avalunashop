import { categoryMenuSchema } from '@/lib/category-menu'
import prisma from '@/lib/prisma'
import { unstable_cache } from 'next/cache'

const CONTRACT_SETTING = 'Setting' as const
const CODE_INVALID_MENU_SETTINGS_KIND = 'INVALID_MENU_SETTINGS_KIND' as const
const CONTRACT_NULL = 'null' as const
const CONTRACT_CATEGORY_MENU_V1 = 'category-menu-v1' as const
const DATE_CATEGORY_MENU_FORMAT = 'category-menu' as const

export const CATEGORY_MENU_KEY = 'storefront-category-menu'

export async function readCategoryMenuSettings() {
   const row = await prisma.appSetting.findUnique({
      where: { key: CATEGORY_MENU_KEY },
      select: { value: true, kind: true, isActive: true },
   })
   if (!row?.isActive) return []
   if (row.kind !== CONTRACT_SETTING)
      throw new Error(CODE_INVALID_MENU_SETTINGS_KIND)
   return categoryMenuSchema.parse(JSON.parse(row.value ?? CONTRACT_NULL))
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
   [CONTRACT_CATEGORY_MENU_V1],
   { revalidate: 60, tags: [DATE_CATEGORY_MENU_FORMAT] }
)
