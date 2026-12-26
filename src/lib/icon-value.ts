/**
 * Stored icon values, shared by the content document (menus, shortcuts,
 * socials, category icons) and every picker that edits them.
 *
 * Three shapes, all plain strings so existing documents keep working:
 * - a legacy curated name (`home`, `bag`, …) — rendered from the small
 *   static map in `content-icon.tsx`, zero extra bundle;
 * - `lucide:<kebab-name>` — any lucide-react icon, lazy-loaded on render;
 * - `custom:<id>` — an operator-uploaded, server-sanitized SVG stored in
 *   the `CustomIcon` table and served from `/api/icons/<id>`.
 */
export const CONTENT_ICONS = [
   'none',
   'home',
   'grid',
   'bag',
   'user',
   'phone',
   'mail',
   'info',
   'help',
   'truck',
   'gift',
   'sparkles',
   'watch',
   'shirt',
   'headphones',
   'laptop',
   'cable',
   'zap',
   'instagram',
   'link',
   'book',
] as const

export type LegacyContentIconName = (typeof CONTENT_ICONS)[number]

export type ContentIconName =
   LegacyContentIconName | `lucide:${string}` | `custom:${string}`

const LUCIDE_PREFIX = 'lucide:'
const CUSTOM_PREFIX = 'custom:'
const LUCIDE_NAME_PATTERN = /^[a-z0-9-]+$/
const CUSTOM_ID_PATTERN = /^[a-z0-9]{8,64}$/i
export const MAX_ICON_VALUE_LENGTH = 96

export type ParsedIconValue =
   | { kind: 'none' }
   | { kind: 'legacy'; name: LegacyContentIconName }
   | { kind: 'lucide'; name: string }
   | { kind: 'custom'; id: string }

export function isLegacyContentIcon(
   value: string
): value is LegacyContentIconName {
   return (CONTENT_ICONS as readonly string[]).includes(value)
}

export function isValidIconValue(value: string): boolean {
   if (value.length > MAX_ICON_VALUE_LENGTH) return false
   if (isLegacyContentIcon(value)) return true
   if (value.startsWith(LUCIDE_PREFIX)) {
      const name = value.slice(LUCIDE_PREFIX.length)
      return (
         LUCIDE_NAME_PATTERN.test(name) &&
         !name.startsWith('-') &&
         !name.endsWith('-') &&
         !name.includes('--')
      )
   }
   if (value.startsWith(CUSTOM_PREFIX)) {
      return CUSTOM_ID_PATTERN.test(value.slice(CUSTOM_PREFIX.length))
   }
   return false
}

export function parseIconValue(value: string): ParsedIconValue {
   if (value === 'none' || !isValidIconValue(value)) return { kind: 'none' }
   if (isLegacyContentIcon(value)) return { kind: 'legacy', name: value }
   if (value.startsWith(LUCIDE_PREFIX)) {
      return { kind: 'lucide', name: value.slice(LUCIDE_PREFIX.length) }
   }
   return { kind: 'custom', id: value.slice(CUSTOM_PREFIX.length) }
}

export function lucideIconValue(name: string): ContentIconName {
   return `${LUCIDE_PREFIX}${name}`
}

export function customIconValue(id: string): ContentIconName {
   return `${CUSTOM_PREFIX}${id}`
}

/** Public URL serving a sanitized custom icon (see `api/icons/[id]`). */
export function customIconUrl(id: string): string {
   return `/api/icons/${encodeURIComponent(id)}`
}
