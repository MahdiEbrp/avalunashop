import { verifyCsrf } from '@/lib/csrf'
import { type SessionRole, verifyJWT } from '@/lib/jwt'
import {
   ADMIN_WRITE_POLICY,
   CHECKOUT_POLICY,
   USER_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import {
   ADMIN_LOGGED_IN_COOKIE,
   ADMIN_TOKEN_COOKIE,
   USER_LOGGED_IN_COOKIE,
   USER_TOKEN_COOKIE,
} from '@/lib/session'
import {
   isSessionInfrastructureError,
   withSessionStore,
} from '@/lib/session-errors'
import { isSessionRevoked } from '@/lib/session-store'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { getErrorResponse } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'node:crypto'

const API_PRODUCTS_SUGGEST = '/api/products/suggest' as const
const HTTP_GET_METHOD = 'GET' as const
const API_SUBSCRIPTION_EMAIL = '/api/subscription/email' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const AUTHORIZATION = 'Authorization' as const
const BEARER = 'Bearer ' as const
const RETURN_AUTH_HEADER_SLICE_7 = 7
const API_ORDERS = '/api/orders' as const
const API_PAYMENTS = '/api/payments' as const
const USER_WRITE = 'user-write' as const
const ADMIN_WRITE = 'admin-write' as const
const CHECKOUT_WRITE = 'checkout-write' as const
const RATE_LIMIT = 'rate-limit' as const
const IF_IS_API_RETURN_GET_ERRO_503 = 503
const SESSION_STORE_UNAVAILABLE_2 = 'SESSION_STORE_UNAVAILABLE' as const
const DOCTYPE_HTML_HTML_LANG_FA_DIR_RTL_META_CHARSET_UTF_8 =
   '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">' as const
const BODY_STYLE_FONT_FAMILY_SANS_SERIF_PADDING_2REM_TEXT_AL =
   '<body style="font-family:sans-serif;padding:2rem;text-align:center">' as const
const STRING_P = '<p>' as const
const P_BODY_HTML = '</p></body></html>' as const
const TEXT_HTML_CHARSET_UTF_8 = 'text/html; charset=utf-8' as const
const VALUE_30 = '30' as const
const REFRESH = 'refresh' as const
const INVALID_TOKEN_PAYLOAD = 'Invalid token payload' as const
const USER_2 = 'user' as const
const IS_SESSION_REVOKED = 'isSessionRevoked' as const
const SESSION_HAS_BEEN_REVOKED = 'Session has been revoked' as const
const HTTP_UNAUTHORIZED_STATUS = 401
const ADMIN_2 = '/admin' as const
const API_ADMIN = '/api/admin' as const
const STRING_CONST_IS_API_IS_UNDER_PA = '/api' as const
const API_INTERNAL = '/api/internal' as const
const ADMIN_LOGIN = '/admin/login' as const
const LOGIN = '/login' as const
const INVALID_TOKEN = 'INVALID TOKEN' as const
const ADMIN_3 = 'admin' as const
const ADMIN_ROLE_REQUIRED = 'ADMIN ROLE REQUIRED' as const
const X_USER_ID = 'X-USER-ID' as const
const X_USER_ROLE = 'X-USER-ROLE' as const
const UNAUTHORIZED_2 = 'UNAUTHORIZED' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.proxy' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * Single proxy for the whole app (Next.js 16 renamed `middleware` to `proxy`).
 *
 * Enforces:
 *   1. CSRF protection (`Sec-Fetch-Site`, `Origin`/`Referer`, `Content-Type`) on
 *      all mutating `/api/**` routes except `CRON_SECRET`-authenticated `/api/internal/**`.
 *   2. Endpoint rate limiting for `/api/health` and authenticated mutations.
 *   3. JWT signature, audience/issuer, access-token type, role isolation, and
 *      real-time server-side revocation (`isSessionRevoked`).
 */

const PUBLIC_PREFIXES = ['/api/auth', '/api/internal']

/* The one `/api/auth` route that needs a session: changing your own customer
   password from the profile. It stays behind the token check so the handler
   receives the verified `X-USER-ID` / `X-USER-ROLE` like the profile APIs,
   instead of trusting identity headers on a public route. */
const SESSION_REQUIRED_AUTH_PATHS = new Set(['/api/auth/password/change'])
/**
 * The install surface is public by necessity — there is no account to
 * authenticate with before the first administrator exists — and only that
 * surface: the two install endpoints and the wizard page. Every handler
 * re-checks the installation state on its own, so "public" here never means
 * "unauthenticated sensitive operation"; it means "a route whose own guard is
 * stronger than a token check".
 */
const PUBLIC_PATHS = new Set([
   '/api/health',
   // Only sign-in/reset/logout are public, not all future admin auth routes.
   '/api/admin/auth/password',
   '/api/admin/auth/otp/email/try',
   '/api/admin/auth/otp/email/verify',
   '/api/admin/auth/reset-password',
   '/api/admin/auth/logout',
   '/api/admin/auth/refresh',
   '/admin/login',
   '/admin/login/reset-password',
   '/api/payments/tabapay/callback',
   '/install',
   '/api/install/status',
   '/api/install/test-email',
   '/api/install/complete',
])

/** Identity headers only this proxy may write. */
const IDENTITY_HEADERS = ['X-USER-ID', 'X-USER-ROLE'] as const
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const PAGE_OPERATION_HEADER = 'X-Page-Operation' as const
const REQUEST_HASH_HEADER = 'X-Request-Hash' as const
const FETCH_SITE_HEADER = 'sec-fetch-site' as const
const SAME_ORIGIN = 'same-origin' as const
const CALLBACK_PATH = '/api/payments/tabapay/callback' as const
const REQUEST_HASH_REQUIRED = 'REQUEST_HASH_REQUIRED' as const
const REQUEST_HASH_MISMATCH = 'REQUEST_HASH_MISMATCH' as const
const SHA256 = 'sha256' as const
const HASH_PREFIX_SEPARATOR = ':' as const
const HEX = 'hex' as const
const PAGE_ID_PATTERN =
   /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const REQUEST_HASH_PATTERN = /^[0-9a-f]{64}$/i

function isUnder(pathname: string, prefix: string): boolean {
   const formatPrefixLine116 = () => {
      const formatted = `${prefix}/` as const
      return formatted
   }
   return pathname === prefix || pathname.startsWith(formatPrefixLine116())
}

function isPublic(pathname: string, method: string): boolean {
   // Public autocomplete only; other product endpoints retain their own policy.
   if (pathname === API_PRODUCTS_SUGGEST && method === HTTP_GET_METHOD)
      return true

   // Published-product reviews are readable by guests; writes stay protected.
   if (
      method === HTTP_GET_METHOD &&
      /^\/api\/products\/[^/]+\/reviews$/.test(pathname)
   ) {
      return true
   }

   /* Custom icons render as `<img>` in the storefront drawer (guests) and
      the admin panel (admin cookie only, which this proxy does not read
      for non-admin APIs) — behind auth every one is a broken image. The
      bytes were allowlist-sanitized at upload and the route serves them
      with a sandbox CSP + nosniff, so the read is public like any image;
      upload/delete stay on the permission-gated admin route. */
   if (
      method === HTTP_GET_METHOD &&
      /^\/api\/icons\/[a-z0-9]{8,64}$/i.test(pathname)
   ) {
      return true
   }

   if (pathname === API_SUBSCRIPTION_EMAIL && method === HTTP_DELETE_METHOD) {
      return true
   }

   if (SESSION_REQUIRED_AUTH_PATHS.has(pathname)) return false

   return (
      PUBLIC_PATHS.has(pathname) ||
      PUBLIC_PREFIXES.some((prefix) => isUnder(pathname, prefix))
   )
}

function withoutIdentityHeaders(headers: Headers): Headers {
   const clean = new Headers(headers)

   for (const name of IDENTITY_HEADERS) clean.delete(name)

   return clean
}

function resolveToken(
   req: NextRequest,
   isAdminScope: boolean
): string | undefined {
   if (isAdminScope && req.cookies.has(ADMIN_TOKEN_COOKIE)) {
      return req.cookies.get(ADMIN_TOKEN_COOKIE)?.value
   }

   if (req.cookies.has(USER_TOKEN_COOKIE)) {
      return req.cookies.get(USER_TOKEN_COOKIE)?.value
   }

   const authHeader = req.headers.get(AUTHORIZATION)
   if (authHeader?.startsWith(BEARER)) {
      return authHeader.slice(RETURN_AUTH_HEADER_SLICE_7)
   }

   return undefined
}

async function checkMutationRateLimit(
   req: NextRequest,
   pathname: string,
   actorId: string,
   isAdminAPI: boolean
): Promise<NextResponse | null> {
   if (!MUTATING_METHODS.has(req.method.toUpperCase())) return null

   const isCheckout =
      isUnder(pathname, API_ORDERS) || isUnder(pathname, API_PAYMENTS)

   let policy = USER_WRITE_POLICY
   let scope: string = USER_WRITE
   if (isAdminAPI) {
      policy = ADMIN_WRITE_POLICY
      scope = ADMIN_WRITE
   } else if (isCheckout) {
      policy = CHECKOUT_POLICY
      scope = CHECKOUT_WRITE
   }

   const verdict = await withSessionStore(RATE_LIMIT, () =>
      consume(limitKey(scope, clientIp(req), actorId), policy)
   )

   return verdict.allowed ? null : tooManyRequests(verdict.retryAfterSeconds)
}

function clearBrokenSessionRedirect(
   req: NextRequest,
   loginPath: string,
   isAdminArea: boolean
): NextResponse {
   const redirect = NextResponse.redirect(new URL(loginPath, req.url))
   if (isAdminArea) {
      redirect.cookies.delete(ADMIN_TOKEN_COOKIE)
      redirect.cookies.delete(ADMIN_LOGGED_IN_COOKIE)
   }
   redirect.cookies.delete(USER_TOKEN_COOKIE)
   redirect.cookies.delete(USER_LOGGED_IN_COOKIE)
   return redirect
}

/**
 * The session store (Redis) could not answer. Nothing about the caller's token
 * is known to be wrong, so nothing is deleted: a page gets a plain error page
 * and an API call gets a retryable 503, instead of a logout that would still be
 * in effect after the store came back.
 */
function sessionStoreUnavailable(
   req: NextRequest,
   isAPI: boolean
): NextResponse {
   if (isAPI)
      return getErrorResponse(
         IF_IS_API_RETURN_GET_ERRO_503,
         SESSION_STORE_UNAVAILABLE_2
      )

   /* A self-contained page: it must not depend on the app router rendering
      while the session store is down, and it must not look like a logout. */
   const body =
      DOCTYPE_HTML_HTML_LANG_FA_DIR_RTL_META_CHARSET_UTF_8 +
      String(runtimeT.raw('messageLine178')) +
      BODY_STYLE_FONT_FAMILY_SANS_SERIF_PADDING_2REM_TEXT_AL +
      String(runtimeT.raw('messageLine180')) +
      STRING_P +
      runtimeT('messageLine182') +
      runtimeT('messageLine183') +
      P_BODY_HTML

   return new NextResponse(body, {
      /* 503, not 401: the session may be perfectly valid. `Retry-After`
            keeps crawlers and monitors from hammering the store while it is
            down. */
      status: 503,
      headers: {
         'Content-Type': TEXT_HTML_CHARSET_UTF_8,
         'Cache-Control': RESPONSE_CACHE_NO_STORE,
         'Retry-After': VALUE_30,
      },
   })
}

async function verifyActiveAccessSession(
   token: string
): Promise<{ sub: string; role: SessionRole }> {
   /* Token verification failing is a session problem; the revocation lookup
      failing is an infrastructure problem. They are kept apart so the caller's
      `catch` can tell them apart. */
   const { sub, role, type, jti, iat } = await verifyJWT(token)

   if (!sub || type === REFRESH) {
      throw new Error(INVALID_TOKEN_PAYLOAD)
   }

   const resolvedRole: SessionRole = role ?? USER_2
   const revoked = await withSessionStore(IS_SESSION_REVOKED, () =>
      isSessionRevoked({ sub, role: resolvedRole, jti, iat })
   )

   if (revoked) {
      throw new Error(SESSION_HAS_BEEN_REVOKED)
   }

   return { sub, role: resolvedRole }
}

async function handleApiPreflightGuards(
   req: NextRequest,
   isAPI: boolean,
   isInternalAPI: boolean
): Promise<NextResponse | null> {
   /* State-changing API requests (except CRON_SECRET-authenticated /api/internal/**)
      must pass Origin / Sec-Fetch-Site / Content-Type CSRF validation first.

      `/api/health` is not limited here: it limits itself in its own handler, and
      counting the probe twice spent two buckets per request, so a monitor at
      60/min was cut off at 30/min. */
   if (isAPI && !isInternalAPI) {
      const csrfRejected = verifyCsrf(req)
      if (csrfRejected) return csrfRejected
   }

   // Server-to-server cron/callback requests are outside the browser protocol.
   // Only same-origin browser mutations must carry the page-scoped fingerprint.
   if (
      !isAPI ||
      isInternalAPI ||
      req.nextUrl.pathname === CALLBACK_PATH ||
      !MUTATING_METHODS.has(req.method.toUpperCase()) ||
      req.headers.get(FETCH_SITE_HEADER) !== SAME_ORIGIN
   )
      return null

   const pageId = req.headers.get(PAGE_OPERATION_HEADER)
   const suppliedHash = req.headers.get(REQUEST_HASH_HEADER)
   if (
      !pageId ||
      !suppliedHash ||
      !PAGE_ID_PATTERN.test(pageId) ||
      !REQUEST_HASH_PATTERN.test(suppliedHash)
   )
      return NextResponse.json(
         { message: REQUEST_HASH_REQUIRED },
         { status: 400 }
      )

   const prefix = JSON.stringify([
      pageId,
      req.method.toUpperCase(),
      req.nextUrl.pathname + req.nextUrl.search,
   ])
   const bytes = new Uint8Array(await req.clone().arrayBuffer())
   const expectedHash = createHash(SHA256)
      .update(prefix)
      .update(HASH_PREFIX_SEPARATOR)
      .update(bytes)
      .digest(HEX)
   if (suppliedHash.toLowerCase() !== expectedHash)
      return NextResponse.json(
         { message: REQUEST_HASH_MISMATCH },
         { status: 400 }
      )

   return null
}

function unauthenticatedResponse(
   req: NextRequest,
   isAPI: boolean,
   loginPath: string,
   message: string
): NextResponse {
   if (isAPI) return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, message)
   return NextResponse.redirect(new URL(loginPath, req.url))
}

export async function proxy(req: NextRequest) {
   const { pathname } = req.nextUrl
   const method = req.method.toUpperCase()

   const isAdminArea = pathname.startsWith(ADMIN_2)
   const isAdminAPI = isUnder(pathname, API_ADMIN)
   const isAPI = isUnder(pathname, STRING_CONST_IS_API_IS_UNDER_PA)
   const isInternalAPI = isUnder(pathname, API_INTERNAL)

   const preflightRejected = await handleApiPreflightGuards(
      req,
      isAPI,
      isInternalAPI
   )
   if (preflightRejected) return preflightRejected

   /* A public route must never see identity headers from the client, or a
      future handler that trusts `X-USER-ID` could be impersonated. */
   if (isPublic(pathname, method)) {
      return NextResponse.next({
         request: { headers: withoutIdentityHeaders(req.headers) },
      })
   }

   const isAdminScope = isAdminArea || isAdminAPI
   const loginPath = isAdminArea ? ADMIN_LOGIN : LOGIN
   const token = resolveToken(req, isAdminScope)

   if (!token) {
      return unauthenticatedResponse(req, isAPI, loginPath, INVALID_TOKEN)
   }

   try {
      const { sub, role: resolvedRole } = await verifyActiveAccessSession(token)

      /* Admin scope is a role check, not just "is signed in": a storefront
         session must never reach the admin API or the admin panel. The token
         stays valid for the storefront, so it is not cleared here. */
      if (isAdminScope && resolvedRole !== ADMIN_3) {
         return unauthenticatedResponse(
            req,
            isAPI,
            loginPath,
            ADMIN_ROLE_REQUIRED
         )
      }

      if (isAPI) {
         const rateLimited = await checkMutationRateLimit(
            req,
            pathname,
            sub,
            isAdminAPI
         )
         if (rateLimited) return rateLimited
      }

      /* Identity comes from the verified token only, so both headers are
         overwritten rather than trusted from the client. */
      const requestHeaders = new Headers(req.headers)
      requestHeaders.set(X_USER_ID, sub)
      requestHeaders.set(X_USER_ROLE, resolvedRole)

      return NextResponse.next({ request: { headers: requestHeaders } })
   } catch (error) {
      if (isSessionInfrastructureError(error)) {
         return sessionStoreUnavailable(req, isAPI)
      }

      if (isAPI)
         return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, UNAUTHORIZED_2)

      return clearBrokenSessionRedirect(req, loginPath, isAdminArea)
   }
}

export const config = {
   /* `/install` is matched so the identity headers are stripped there too: the
      wizard page itself does not trust `X-USER-*`, but a page that a future
      handler reads is one header away from doing so. */
   matcher: ['/profile/:path*', '/admin/:path*', '/api/:path*', '/install'],
}
