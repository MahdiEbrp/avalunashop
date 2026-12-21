import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const VALUE_ = '#' as const
const TRIPLE_COUNT = 3
const CONST_G_NUMBER_PARSE_INT__5 = 5
const CONST_B_NUMBER_PARSE_INT__7 = 7
const RETURN_R_G_B_299 = 299
const RETURN_R_G_B_587 = 587
const RETURN_R_G_B_114 = 114
const MILLISECONDS_PER_SECOND = 1000
const RETURN_R_G_B_140 = 140

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_color_palette' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})
/**
 * The colours offered in the attribute-option picker, plus the helpers that
 * turn a hex string into something a swatch can render.
 *
 * The hex values are the ones shoppers recognise for these names — «قرمز»
 * rendering as a dusty pink would be worse than showing no colour at all, so
 * the palette is opinionated rather than a generic 16-colour set.
 */

export interface PaletteColor {
   /** Persian name, shown as the tooltip and used as the default option label. */
   name: string
   hex: string
}

export const COLOR_PALETTE: readonly PaletteColor[] = [
   { name: runtimeT('nameLine17'), hex: '#000000' },
   { name: runtimeT('nameLine18'), hex: '#FFFFFF' },
   { name: runtimeT('nameLine19'), hex: '#6B7280' },
   { name: runtimeT('nameLine20'), hex: '#C0C0C0' },
   { name: runtimeT('nameLine21'), hex: '#DC2626' },
   { name: runtimeT('nameLine22'), hex: '#F97316' },
   { name: runtimeT('nameLine23'), hex: '#FACC15' },
   { name: runtimeT('nameLine24'), hex: '#16A34A' },
   { name: runtimeT('nameLine25'), hex: '#14B8A6' },
   { name: runtimeT('nameLine26'), hex: '#2563EB' },
   { name: runtimeT('nameLine27'), hex: '#1E3A8A' },
   { name: runtimeT('nameLine28'), hex: '#7C3AED' },
   { name: runtimeT('nameLine29'), hex: '#DB2777' },
   { name: runtimeT('nameLine30'), hex: '#78350F' },
   { name: runtimeT('nameLine31'), hex: '#D6C7A1' },
   { name: runtimeT('nameLine32'), hex: '#D4AF37' },
] as const

/** `#rrggbb`, upper-cased, or `null` when the input is not a full hex colour. */
export function normalizeHex(value?: string | null): string | null {
   if (!value) return null
   const trimmed = value.trim()
   if (!/^#?[0-9a-fA-F]{6}$/.test(trimmed)) return null
   const formatLine57 = () => {
      const formatted = `#${trimmed.replace(VALUE_, '').toUpperCase()}` as const
      return formatted
   }
   return formatLine57()
}

/**
 * Whether a `#rrggbb` value is dark enough that a check mark drawn on top of
 * it must be white. Uses the ITU-R BT.601 luma weights, which track perceived
 * brightness closely enough for a 16px swatch.
 */
export function isDarkColor(hex: string): boolean {
   const normalized = normalizeHex(hex)
   if (!normalized) return false
   const r = Number.parseInt(normalized.slice(1, TRIPLE_COUNT), 16)
   const g = Number.parseInt(
      normalized.slice(TRIPLE_COUNT, CONST_G_NUMBER_PARSE_INT__5),
      16
   )
   const b = Number.parseInt(
      normalized.slice(
         CONST_G_NUMBER_PARSE_INT__5,
         CONST_B_NUMBER_PARSE_INT__7
      ),
      16
   )
   return (
      (r * RETURN_R_G_B_299 + g * RETURN_R_G_B_587 + b * RETURN_R_G_B_114) /
         MILLISECONDS_PER_SECOND <
      RETURN_R_G_B_140
   )
}
