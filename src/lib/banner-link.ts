/**
 * Admin-managed banner destinations: root-relative storefront routes or HTTPS.
 * Never mount executable schemes, protocol-relative URLs or credentialed URLs.
 * Unsafe/legacy values retain the existing category/catalogue destination.
 */
export function bannerHref(
   linkUrl: string | null | undefined,
   categoryTitle?: string
): string {
   const fallback = categoryTitle
      ? `/products?category=${encodeURIComponent(categoryTitle)}`
      : '/products'
   const value = linkUrl?.trim()
   if (!value || /[\\\u0000-\u0020\u007F]/u.test(value)) return fallback
   if (value.startsWith('/') && !value.startsWith('//')) return value
   if (!value.startsWith('https://')) return fallback
   try {
      const url = new URL(value)
      if (url.username || url.password) return fallback
      return url.href
   } catch {
      return fallback
   }
}
