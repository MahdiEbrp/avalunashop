import { shortcutSettingsSchema } from '@/lib/home-shortcuts'
import prisma from '@/lib/prisma'

const CONTRACT_SETTING = 'Setting' as const
const CODE_INVALID_SHORTCUT_SETTINGS_KIND =
   'INVALID_SHORTCUT_SETTINGS_KIND' as const
const CONTRACT_NULL = 'null' as const

export const HOME_SHORTCUTS_KEY = 'storefront-category-shortcuts'

/** Strict for administration: an unreadable value must not be silently overwritten. */
export async function readHomeShortcutSettings() {
   const row = await prisma.appSetting.findUnique({
      where: { key: HOME_SHORTCUTS_KEY },
      select: { value: true, isActive: true, kind: true },
   })
   if (!row?.isActive) return []
   if (row.kind !== CONTRACT_SETTING)
      throw new Error(CODE_INVALID_SHORTCUT_SETTINGS_KIND)
   return shortcutSettingsSchema.parse(JSON.parse(row.value ?? CONTRACT_NULL))
}

/** Storefront discovery remains usable during a settings outage or malformed value. */
export async function getHomeShortcutSettings() {
   try {
      return await readHomeShortcutSettings()
   } catch {
      return []
   }
}
