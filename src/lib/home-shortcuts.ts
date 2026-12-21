import {
   type StorefrontCategory,
   categoryHref,
} from '@/lib/storefront-category-tree'
import type { ShortcutItem } from '@/types/home'
import { z } from 'zod'

const MAX_CATEGORY_ID_191 = 191
const MAX_SORT_ORDER_100000 = 100_000
const MAX_HOME_SHORTCUT_ITEMS = 200
const CONTRACT_CUSTOM = 'custom' as const
const CODE_DUPLICATE_CATEGORY = 'DUPLICATE_CATEGORY' as const
const MAX_VISIBLE_SHORTCUTS = 10

export const SHORTCUT_ICONS = [
   'phone',
   'laptop',
   'watch',
   'headphones',
   'cable',
   'bag',
   'gift',
   'shirt',
   'sparkles',
   'home',
] as const

export const shortcutSettingsSchema = z
   .array(
      z
         .object({
            categoryId: z.string().min(1).max(MAX_CATEGORY_ID_191),
            icon: z.enum(SHORTCUT_ICONS).nullable(),
            visible: z.boolean(),
            sortOrder: z.number().int().min(0).max(MAX_SORT_ORDER_100000),
         })
         .strict()
   )
   .max(MAX_HOME_SHORTCUT_ITEMS)
   .superRefine((entries, ctx) => {
      const ids = new Set<string>()
      for (const entry of entries) {
         if (ids.has(entry.categoryId))
            ctx.addIssue({
               code: CONTRACT_CUSTOM,
               message: CODE_DUPLICATE_CATEGORY,
            })
         ids.add(entry.categoryId)
      }
   })

export type ShortcutSetting = z.infer<typeof shortcutSettingsSchema>[number]

/** Only eligible root categories supplied by the shared storefront tree may appear. */
export function buildHomeShortcuts(
   categories: readonly StorefrontCategory[],
   settings: readonly ShortcutSetting[]
): ShortcutItem[] {
   const byId = new Map(settings.map((entry) => [entry.categoryId, entry]))
   return categories
      .filter(
         (category) =>
            category.parentId === null &&
            category.productCount > 0 &&
            byId.get(category.id)?.visible !== false
      )
      .map((category, index) => ({
         category,
         index,
         setting: byId.get(category.id),
      }))
      .toSorted(
         (a, b) =>
            (a.setting?.sortOrder ?? a.category.sortOrder) -
               (b.setting?.sortOrder ?? b.category.sortOrder) ||
            a.index - b.index
      )
      .slice(0, MAX_VISIBLE_SHORTCUTS)
      .map(({ category, setting }) => ({
         id: category.id,
         label: category.title,
         href: categoryHref(category.id),
         image: category.image,
         icon: setting?.icon ?? undefined,
      }))
}
