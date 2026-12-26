import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const NFKC_2 = 'NFKC' as const
const HYPHEN_SEPARATOR = '-' as const
const PRODUCT = 'product' as const
const LET_BOUNDED_SLUG_PRODUCT__120 = 120

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_product_url' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})
/** Human-readable titles decorate a stable product ID; titles need not be unique. */
export function productSlug(title: string): string {
   const normalized = title.normalize(NFKC_2).toLowerCase()
   const slug = normalized
      .replaceAll(
         runtimeT('normalized_replaceAllLine5'),
         runtimeT('normalized_replaceAllLine5_2')
      )
      .replaceAll(
         runtimeT('normalized_replaceAll_replacLine6'),
         runtimeT('normalized_replaceAll_replacLine6_2')
      )
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(HYPHEN_SEPARATOR)
   // eslint-disable-next-line @typescript-eslint/no-misused-spread -- Only letters, numbers and hyphens remain; code-point truncation is intentional.
   let bounded = [...(slug ?? PRODUCT)]
      .slice(0, LET_BOUNDED_SLUG_PRODUCT__120)
      .join('')
   while (bounded.endsWith(HYPHEN_SEPARATOR)) bounded = bounded.slice(0, -1)
   // A matched slug starts with a letter/number; the fallback is nonempty too.
   // Truncation and removing trailing separators cannot empty either value.
   return bounded
}

/** Longest stored slug; the same bound `productSlug` truncates titles to. */
export const MAX_PRODUCT_SLUG_LENGTH = LET_BOUNDED_SLUG_PRODUCT__120

const SLUG_SEGMENT = /^[\p{L}\p{N}]+$/u

/**
 * Whether a hand-typed slug may be stored as-is: letter/number segments
 * joined by single hyphens — exactly the shape `productSlug` produces, so a
 * stored slug and a derived one are indistinguishable in a URL. Anything
 * else (spaces, slashes, leading/trailing/doubled hyphens, over-long) is
 * rejected by the API instead of silently rewritten, because the admin typed
 * that URL on purpose.
 */
export function isValidProductSlug(slug: string): boolean {
   return (
      slug.length > 0 &&
      // eslint-disable-next-line @typescript-eslint/no-misused-spread -- Code-point length, matching the bound in `productSlug`.
      [...slug].length <= MAX_PRODUCT_SLUG_LENGTH &&
      slug
         .split(HYPHEN_SEPARATOR)
         .every((segment) => SLUG_SEGMENT.test(segment))
   )
}

/** Drop trailing hyphens without a backtracking-prone regex. */
export function trimTrailingHyphens(value: string): string {
   let end = value.length
   while (end > 0 && value[end - 1] === HYPHEN_SEPARATOR) end -= 1
   return value.slice(0, end)
}

/**
 * Normalise slug text while the admin is still typing it: the same
 * slugifier as the canonical URL, except an empty box stays empty (it means
 * "generate from the title") and a trailing hyphen survives so the next word
 * can be typed after it. The stored value is re-validated server-side.
 */
export function normalizeProductSlugInput(raw: string): string {
   if (!/[\p{L}\p{N}]/u.test(raw)) return ''
   const slug = productSlug(raw)
   /* A trailing space is the admin starting the next word, same as a
      trailing hyphen; eating it would merge the two words. */
   return /[\s-]$/.test(raw) ? `${slug}${HYPHEN_SEPARATOR}` : slug
}

/**
 * The canonical segment for a product: its stored slug when one is set (and
 * still well-formed — a hand-edited row must not break every link), else the
 * title-derived slug existing products have always had. Renaming a product
 * therefore no longer moves its URL once a slug is stored.
 */
export function resolveProductSlug(
   title: string,
   storedSlug?: string | null
): string {
   return storedSlug && isValidProductSlug(storedSlug)
      ? storedSlug
      : productSlug(title)
}

/** Route params can arrive decoded or percent-encoded, depending on the request path.
 * Compare their decoded value, never an encoded URL against a Unicode title.
 * Decoding once also avoids treating a double-encoded path as canonical.
 * A stale segment (the old title slug, a previous stored slug) is not
 * canonical: the route permanent-redirects it to the current one, so old
 * `/product/<id>/<slug>` URLs keep working without ever serving two URLs.
 */
export function isCanonicalProductSlug(
   slug: string[] | undefined,
   title: string,
   storedSlug?: string | null
): boolean {
   if (slug?.length !== 1) return false
   const expected = resolveProductSlug(title, storedSlug)
   if (slug[0] === expected) return true
   try {
      return decodeURIComponent(slug[0]) === expected
   } catch {
      return false
   }
}

export function productPath(
   id: string,
   title: string,
   storedSlug?: string | null
): string {
   const formatProductLine48 = () => {
      const formatted =
         `/product/${encodeURIComponent(id)}/${encodeURIComponent(resolveProductSlug(title, storedSlug))}` as const
      return formatted
   }
   return formatProductLine48()
}

/** Preserve selection/attribution on redirects, but never in canonical metadata. */
export function productQuery(
   params: Record<string, string | string[] | undefined>
): string {
   const query = new URLSearchParams()
   for (const [key, value] of Object.entries(params)) {
      if (Array.isArray(value)) {
         for (const item of value) query.append(key, item)
      } else if (value !== undefined) query.set(key, value)
   }
   const encoded = query.toString()
   const formatLine62 = () => {
      const formatted = `?${encoded}` as const
      return formatted
   }
   return encoded ? formatLine62() : ''
}
