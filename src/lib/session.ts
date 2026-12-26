import {
   type SessionPayload,
   type SessionRole,
   signJWT,
   verifyJWT,
} from '@/lib/jwt'
import { registerRefreshToken, revokeTokenJti } from '@/lib/session-store'
import { NextResponse } from 'next/server'

const LIMIT_30 = 30
const LIMIT_24 = 24
const LIMIT_60 = 60
const LIMIT_8 = 8
const ADMIN = 'admin' as const
const STRICT = 'strict' as const
const API_AUTH = '/api/auth' as const
const API_ADMIN_AUTH = '/api/admin/auth' as const
const LEGACY_REFRESH_PATH = '/api/auth/refresh' as const
const LAX_SAME_SITE_LAX_AS_CONST = 'lax' as const
const ACCESS = 'access' as const
const REFRESH = 'refresh' as const
const DEVELOPMENT = 'development' as const
const SUCCESS = 'success' as const
const ROOT_PATH = '/' as const
const TRUE = 'true' as const
const COOKIE = 'cookie' as const
const LOGGED_OUT_2 = 'LOGGED_OUT' as const
const SEMICOLON_SEPARATOR = ';' as const
const KEY_VALUE_SEPARATOR = '=' as const

/* Short-lived access tokens limit blast radius; rotating HttpOnly refresh
   cookies maintain seamless storefront (30d) and admin (8h) sessions. */
export const ACCESS_TOKEN_MINUTES = 60
export const USER_SESSION_MINUTES = LIMIT_30 * LIMIT_24 * LIMIT_60
export const ADMIN_SESSION_MINUTES = LIMIT_8 * LIMIT_60

export const USER_TOKEN_COOKIE = 'token'
export const ADMIN_TOKEN_COOKIE = 'admin-token'
export const USER_REFRESH_COOKIE = 'refresh-token'
export const ADMIN_REFRESH_COOKIE = 'admin-refresh-token'
export const USER_LOGGED_IN_COOKIE = 'logged-in'
export const ADMIN_LOGGED_IN_COOKIE = 'admin-logged-in'

export function sessionCookieNames(role: SessionRole) {
   return role === ADMIN
      ? {
           access: ADMIN_TOKEN_COOKIE,
           refresh: ADMIN_REFRESH_COOKIE,
           loggedIn: ADMIN_LOGGED_IN_COOKIE,
           sameSite: STRICT,
           refreshPath: API_ADMIN_AUTH,
        }
      : {
           access: USER_TOKEN_COOKIE,
           refresh: USER_REFRESH_COOKIE,
           loggedIn: USER_LOGGED_IN_COOKIE,
           sameSite: LAX_SAME_SITE_LAX_AS_CONST,
           refreshPath: API_AUTH,
        }
}

/**
 * Signs an access + rotating refresh token pair and attaches hardened cookies.
 * The raw JWT is never returned in the JSON body, keeping it strictly HttpOnly.
 */
export async function startSession(
   payload: SessionPayload,
   lifetimeMinutes: number
): Promise<NextResponse> {
   const accessMinutes = Math.min(ACCESS_TOKEN_MINUTES, lifetimeMinutes)
   const accessMaxAge = accessMinutes * LIMIT_60
   const refreshMaxAge = lifetimeMinutes * LIMIT_60
   const refreshJti = crypto.randomUUID()

   const formatAccessMinutesM = () => {
      const formatted = `${accessMinutes}m` as const
      return formatted
   }
   const formatLifetimeMinutesM = () => {
      const formatted = `${lifetimeMinutes}m` as const
      return formatted
   }
   const [accessToken, refreshToken] = await Promise.all([
      signJWT(
         { sub: payload.sub, role: payload.role, type: ACCESS },
         { exp: formatAccessMinutesM() }
      ),
      signJWT(
         { sub: payload.sub, role: payload.role, type: REFRESH },
         { exp: formatLifetimeMinutesM(), jti: refreshJti }
      ),
   ])

   await registerRefreshToken(
      refreshJti,
      { sub: payload.sub, role: payload.role },
      refreshMaxAge
   )

   const names = sessionCookieNames(payload.role)
   const secure = process.env.NODE_ENV !== DEVELOPMENT

   const response = NextResponse.json({ status: SUCCESS }, { status: 200 })

   response.cookies.set({
      name: names.access,
      value: accessToken,
      httpOnly: true,
      sameSite: names.sameSite,
      path: ROOT_PATH,
      secure,
      maxAge: accessMaxAge,
   })
   response.cookies.set({
      name: names.refresh,
      value: refreshToken,
      httpOnly: true,
      sameSite: names.sameSite,
      path: names.refreshPath,
      secure,
      maxAge: refreshMaxAge,
   })
   /* A refresh cookie minted before the per-namespace paths lives under
      `/api/auth/refresh`; delete that copy so it cannot shadow the new
      one on the legacy endpoint. */
   appendLegacyRefreshDeletion(response, payload.role)
   response.cookies.set({
      name: names.loggedIn,
      value: TRUE,
      sameSite: names.sameSite,
      path: ROOT_PATH,
      secure,
      maxAge: refreshMaxAge,
   })

   return response
}

/** Revokes presented access/refresh JWTs in the server blocklist and clears cookies. */
export async function terminateSession(
   req: Request,
   role: SessionRole
): Promise<NextResponse> {
   const names = sessionCookieNames(role)
   const cookieHeader = req.headers.get(COOKIE) ?? ''
   /* Only this namespace's tokens. The old candidate list always included
      the customer access cookie, so signing out of the panel revoked the
      shopper session too while leaving its marker cookie behind — the
      header then claimed signed-in and every customer API answered 401. */
   const candidates = extractCookieValues(cookieHeader, [
      names.access,
      names.refresh,
   ])

   for (const rawToken of candidates) {
      try {
         const claims = await verifyJWT(rawToken)
         await revokeTokenJti(claims.jti, claims.exp)
      } catch {
         /* Already expired or malformed tokens require no server blocklist entry. */
      }
   }

   const response = NextResponse.json({
      status: SUCCESS,
      message: LOGGED_OUT_2,
   })

   response.cookies.delete(names.access)
   response.cookies.delete({ name: names.refresh, path: names.refreshPath })
   appendLegacyRefreshDeletion(response, role)
   response.cookies.delete(names.loggedIn)

   return response
}

function extractCookieValues(
   cookieHeader: string,
   cookieNames: readonly string[]
): string[] {
   if (!cookieHeader) return []
   const wanted = new Set(cookieNames)
   const values: string[] = []

   for (const part of cookieHeader.split(SEMICOLON_SEPARATOR)) {
      const eq = part.indexOf(KEY_VALUE_SEPARATOR)
      if (eq <= 0) continue
      const name = part.slice(0, eq).trim()
      const value = part.slice(eq + 1).trim()
      if (wanted.has(name) && value) values.push(value)
   }

   return values
}

/**
 * Delete the pre-unification refresh cookie (`Path=/api/auth/refresh`).
 *
 * Appended as a raw header on purpose: `response.cookies` is keyed by
 * cookie name, so a second `delete` for the same name at a different path
 * would replace — not accompany — the fresh cookie `startSession` just
 * set, silently logging the user straight back out.
 */
export function appendLegacyRefreshDeletion(
   response: NextResponse,
   role: SessionRole
) {
   const names = sessionCookieNames(role)
   const secure = process.env.NODE_ENV !== DEVELOPMENT
   response.headers.append(
      'set-cookie',
      `${names.refresh}=; Path=${LEGACY_REFRESH_PATH}; Max-Age=0; HttpOnly; SameSite=${names.sameSite}${secure ? '; Secure' : ''}`
   )
}
