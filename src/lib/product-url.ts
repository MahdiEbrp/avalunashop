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

/** Route params can arrive decoded or percent-encoded, depending on the request path.
 * Compare their decoded value, never an encoded URL against a Unicode title.
 * Decoding once also avoids treating a double-encoded path as canonical.
 */
export function isCanonicalProductSlug(
   slug: string[] | undefined,
   title: string
): boolean {
   if (slug?.length !== 1) return false
   const expected = productSlug(title)
   if (slug[0] === expected) return true
   try {
      return decodeURIComponent(slug[0]) === expected
   } catch {
      return false
   }
}

export function productPath(id: string, title: string): string {
   const formatProductLine48 = () => {
      const formatted =
         `/product/${encodeURIComponent(id)}/${encodeURIComponent(productSlug(title))}` as const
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
