/** Human-readable titles decorate a stable product ID; titles need not be unique. */
export function productSlug(title: string): string {
   const normalized = title.normalize('NFKC').toLowerCase()
   const slug = normalized
      .replaceAll('ي', 'ی')
      .replaceAll('ك', 'ک')
      .match(/[\p{L}\p{N}]+/gu)
      ?.join('-')
   // eslint-disable-next-line @typescript-eslint/no-misused-spread -- Only letters, numbers and hyphens remain; code-point truncation is intentional.
   let bounded = [...(slug ?? 'product')].slice(0, 120).join('')
   while (bounded.endsWith('-')) bounded = bounded.slice(0, -1)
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
   return `/product/${encodeURIComponent(id)}/${encodeURIComponent(productSlug(title))}`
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
   return encoded ? `?${encoded}` : ''
}
