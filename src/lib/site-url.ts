const SLASH_CODE_POINT = 0x2F
const HTTPS = 'https:' as const
const HTTP = 'http:' as const
const ROOT_PATH = '/' as const
const MAX_REDIRECT_PATH_LENGTH = 512
const DOUBLE_SLASH_PREFIX = '//' as const
const SLASH_BACKSLASH_PREFIX = '/\\' as const
const NULL_CHARACTER = '\u0000' as const
const LOGIN_PATH = '/login' as const
const ADMIN_PATH = '/admin' as const
/**
 * Canonical site URL.
 *
 * One source of truth for every absolute URL the app emits — metadata,
 * `sitemap.xml`, `robots.txt`, OAuth callbacks, payment redirects and the links
 * inside transactional email. The old code hard-coded
 * `https://avalunashop.vercel.app` in some files and read `NEXT_PUBLIC_URL`
 * (unset in production) in others, which produced `undefined/products/…` in the
 * sitemap and broken email links.
 *
 * A trailing slash is stripped so `new URL(path, siteUrl)` never emits `//`.
 */

export const FALLBACK_SITE_URL = 'https://avalunashop.vercel.app'

function trimTrailingSlashes(value: string): string {
   /* `endsWith`/`slice` instead of a `\/+$` regex: the anchored quantifier can
      backtrack over a long run of slashes, which a deployed URL is not worth. */
   let end = value.length
   while (end > 0 && value.codePointAt(end - 1) === SLASH_CODE_POINT) end -= 1

   return value.slice(0, end)
}

/**
 * Resolve the canonical origin.
 *
 * `NEXT_PUBLIC_URL` wins because it is the value inlined into client bundles and
 * therefore the one a browser will actually use; `APP_URL` and
 * `NEXT_PUBLIC_APP_URL` remain supported for deployments that only set those.
 * An unparseable value falls back rather than crashing metadata generation.
 */
export function resolveSiteUrl(env: NodeJS.ProcessEnv = process.env): string {
   const candidate =
      env.NEXT_PUBLIC_URL || env.APP_URL || env.NEXT_PUBLIC_APP_URL || ''

   if (!candidate) return FALLBACK_SITE_URL

   try {
      const parsed = new URL(candidate)
      if (parsed.protocol !== HTTPS && parsed.protocol !== HTTP) {
         return FALLBACK_SITE_URL
      }

      return (
         trimTrailingSlashes(parsed.origin) +
         trimTrailingSlashes(parsed.pathname)
      )
   } catch {
      return FALLBACK_SITE_URL
   }
}

/** Absolute URL for an app path, e.g. `absoluteUrl('/terms')`. */
export function absoluteUrl(path: string, base = resolveSiteUrl()): string {
   const formatPath = () => {
      const formatted = `/${path}` as const
      return formatted
   }
   const normalizedPath = path.startsWith(ROOT_PATH) ? path : formatPath()

   return `${base}${normalizedPath}`
}

/**
 * Validate an in-app redirect target taken from a query string.
 *
 * Only a same-site absolute path is allowed: `//evil.example` and
 * `https://evil.example` both parse as external and would turn the login page
 * into an open redirect. Anything else falls back to the home page.
 */
export function safeNextPath(
   raw: unknown,
   fallback: string = ROOT_PATH
): string {
   if (typeof raw !== 'string' || raw === '') return fallback
   if (raw.length > MAX_REDIRECT_PATH_LENGTH) return fallback
   if (!raw.startsWith(ROOT_PATH)) return fallback
   /* `//host` and `/\host` are protocol-relative and leave the site. */
   if (raw.startsWith(DOUBLE_SLASH_PREFIX) || raw.startsWith(SLASH_BACKSLASH_PREFIX)) return fallback
   if (raw.includes(NULL_CHARACTER)) return fallback

   /* Defence in depth: every input that could make `new URL` throw is already
      rejected above, but a future relaxation of those guards must not turn the
      login page into a crash. */
   /* v8 ignore next 8 */
   try {
      const parsed = new URL(raw, FALLBACK_SITE_URL)
      if (parsed.origin !== FALLBACK_SITE_URL) return fallback

      return `${parsed.pathname}${parsed.search}${parsed.hash}`
   } catch {
      return fallback
   }
}

/**
 * A return path for the *customer* sign-in door.
 *
 * On top of {@link safeNextPath}, the login pages themselves and the whole
 * panel are not customer destinations: `/login?next=/login` would bounce a
 * freshly signed-in customer straight back to the form, and a panel path
 * would hand a customer-only session to the admin door. Checkout's
 * `/checkout` (and every other storefront path) passes through untouched.
 */
export function safeStorefrontNextPath(
   raw: unknown,
   fallback: string = ROOT_PATH
): string {
   const nextPath = safeNextPath(raw, '')
   if (!nextPath) return fallback

   const pathname = nextPath.split(/[?#]/, 1)[0]
   if (
      pathname === LOGIN_PATH ||
      pathname === ADMIN_PATH ||
      pathname.startsWith(`${ADMIN_PATH}/`)
   ) {
      return fallback
   }
   return nextPath
}
