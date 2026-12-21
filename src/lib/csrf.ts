import { getErrorResponse } from '@/lib/utils'
import { NextRequest, NextResponse } from 'next/server'

const CONTENT_TYPE = 'content-type' as const
const CONTENT_LENGTH = 'content-length' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const ZERO = '0' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const SEC_FETCH_SITE = 'sec-fetch-site' as const
const CROSS_SITE = 'cross-site' as const
const HTTP_FORBIDDEN_STATUS = 403
const CSRF_CROSS_SITE_BLOCKED = 'CSRF CROSS SITE BLOCKED' as const
const ORIGIN_2 = 'origin' as const
const REFERER = 'referer' as const
const CSRF_ORIGIN_MISMATCH = 'CSRF ORIGIN MISMATCH' as const
const SAME_SITE = 'same-site' as const
const CSRF_ORIGIN_REQUIRED = 'CSRF ORIGIN REQUIRED' as const
const LIMIT_415 = 415
const UNSUPPORTED_MEDIA_TYPE = 'UNSUPPORTED MEDIA TYPE' as const

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function parseOrigin(raw: string | null | undefined): string | null {
   if (!raw) return null
   try {
      return new URL(raw).origin
   } catch {
      return null
   }
}

export function allowedOrigins(req: NextRequest): Set<string> {
   const origins = new Set<string>([req.nextUrl.origin])

   for (const candidate of [
      process.env.APP_URL,
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.NEXT_PUBLIC_URL,
   ]) {
      const parsed = parseOrigin(candidate)
      if (parsed) origins.add(parsed)
   }

   return origins
}

function hasAcceptableContentType(req: NextRequest): boolean {
   const contentType = req.headers.get(CONTENT_TYPE)

   /* Empty-body DELETE/POST calls (such as DELETE /api/admin/brands/[id] or
      POST /api/auth/logout) carry no form payload; any non-JSON media type
      like application/x-www-form-urlencoded, multipart/form-data, or
      text/plain is rejected so HTML <form> CSRF cannot reach JSON handlers. */
   if (!contentType) {
      const contentLength = req.headers.get(CONTENT_LENGTH)
      return (
         req.method === HTTP_DELETE_METHOD ||
         contentLength === ZERO ||
         contentLength === null
      )
   }

   return contentType.toLowerCase().startsWith(JSON_CONTENT_TYPE)
}

/**
 * Enforces multi-layer CSRF protection for cookie-authenticated state-changing
 * API requests:
 * 1. Blocks cross-site Fetch Metadata (`Sec-Fetch-Site: cross-site`) and
 *    blocks sibling-subdomain `same-site` requests without a matching `Origin`.
 * 2. Verifies `Origin` (or `Referer` fallback) against the application's exact
 *    allowed origin set.
 * 3. Rejects HTML-form simple-request `Content-Type` values (`text/plain`,
 *    `application/x-www-form-urlencoded`, `multipart/form-data`).
 */
export function verifyCsrf(req: NextRequest): NextResponse | null {
   if (!MUTATING_METHODS.has(req.method.toUpperCase())) return null

   const secFetchSite = req.headers.get(SEC_FETCH_SITE)?.toLowerCase()
   if (secFetchSite === CROSS_SITE) {
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, CSRF_CROSS_SITE_BLOCKED)
   }

   const allowed = allowedOrigins(req)
   const originHeader = req.headers.get(ORIGIN_2)
   const refererHeader = req.headers.get(REFERER)

   if (originHeader !== null) {
      const parsedOrigin = parseOrigin(originHeader)
      if (!parsedOrigin || !allowed.has(parsedOrigin)) {
         return getErrorResponse(HTTP_FORBIDDEN_STATUS, CSRF_ORIGIN_MISMATCH)
      }
   } else if (refererHeader !== null) {
      const parsedReferer = parseOrigin(refererHeader)
      if (!parsedReferer || !allowed.has(parsedReferer)) {
         return getErrorResponse(HTTP_FORBIDDEN_STATUS, CSRF_ORIGIN_MISMATCH)
      }
   } else if (secFetchSite === SAME_SITE) {
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, CSRF_ORIGIN_REQUIRED)
   }

   if (!hasAcceptableContentType(req)) {
      return getErrorResponse(LIMIT_415, UNSUPPORTED_MEDIA_TYPE)
   }

   return null
}
