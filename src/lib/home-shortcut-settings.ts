import { shortcutSettingsSchema } from '@/lib/home-shortcuts'
import prisma from '@/lib/prisma'

export const HOME_SHORTCUTS_KEY = 'storefront-category-shortcuts'

/** Strict for administration: an unreadable value must not be silently overwritten. */
export async function readHomeShortcutSettings() {
   const row = await prisma.appSetting.findUnique({
      where: { key: HOME_SHORTCUTS_KEY },
      select: { value: true, isActive: true, kind: true },
   })
   if (!row?.isActive) return []
   if (row.kind !== 'Setting') throw new Error('INVALID_SHORTCUT_SETTINGS_KIND')
   return shortcutSettingsSchema.parse(JSON.parse(row.value ?? 'null'))
}

/** Storefront discovery remains usable during a settings outage or malformed value. */
export async function getHomeShortcutSettings() {
   try {
      return await readHomeShortcutSettings()
   } catch {
      return []
   }
}
