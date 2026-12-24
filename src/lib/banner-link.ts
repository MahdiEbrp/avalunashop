const PRODUCTS = '/products' as const
const ROOT_PATH = '/' as const
const DOUBLE_SLASH_PREFIX = '//' as const
const HTTPS_2 = 'https://' as const
/**
 * Admin-managed banner destinations: root-relative storefront routes or HTTPS.
 * Never mount executable schemes, protocol-relative URLs or credentialed URLs.
 * Unsafe/legacy values retain the existing category/catalogue destination.
 */
export function bannerHref(
   linkUrl: string | null | undefined,
   categoryTitle?: string
): string {
   const formatProductsCategoryEncodeUricomponentCategoryT = () => {
      const formatted =
         `/products?category=${encodeURIComponent(categoryTitle ?? '')}` as const
      return formatted
   }
   const fallback = categoryTitle
      ? formatProductsCategoryEncodeUricomponentCategoryT()
      : PRODUCTS
   const value = linkUrl?.trim()
   if (!value || /[\\\u0000-\u0020\u007F]/u.test(value)) return fallback
   if (value.startsWith(ROOT_PATH) && !value.startsWith(DOUBLE_SLASH_PREFIX)) return value
   if (!value.startsWith(HTTPS_2)) return fallback
   try {
      const url = new URL(value)
      if (url.username || url.password) return fallback
      return url.href
   } catch {
      return fallback
   }
}
