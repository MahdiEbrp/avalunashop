const CONTRACT_NFKD = 'NFKD' as const
const SLUG_SEPARATOR = '-' as const
const SPACE_SEPARATOR = ' ' as const
const ZWNJ = '\u200C' as const

/**
 * Unicode-aware URL slugifier without dynamic RegExp construction.
 *
 * ZWNJ (نیم‌فاصله, U+200C) is a word boundary, not noise: «راه‌راه» slugs to
 * «راه-راه», exactly as `productSlug` does, instead of gluing the halves into
 * «راهراه». Only the slug folds it — stored and displayed text keeps the ZWNJ.
 */
export function slugify(input: string): string {
   return input
      .normalize(CONTRACT_NFKD)
      .replaceAll(ZWNJ, SPACE_SEPARATOR)
      .replaceAll(/[\u0300-\u036F\u064B-\u0652]/g, '')
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}\s-]/gu, ' ')
      .trim()
      .replaceAll(/\s+/g, SLUG_SEPARATOR)
      .split(SLUG_SEPARATOR)
      .filter((part) => part.length > 0)
      .join(SLUG_SEPARATOR)
}
