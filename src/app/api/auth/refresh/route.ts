import { isAdministrator } from '@/lib/admin-scope'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { type SessionRole, verifyJWT } from '@/lib/jwt'
import prisma from '@/lib/prisma'
import {
   AUTH_VERIFY_IP_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import {
   ADMIN_REFRESH_COOKIE,
   ADMIN_SESSION_MINUTES,
   USER_REFRESH_COOKIE,
   USER_SESSION_MINUTES,
   sessionCookieNames,
   startSession,
} from '@/lib/session'
import {
   isSessionInfrastructureError,
   withSessionStore,
} from '@/lib/session-errors'
import { consumeRefreshToken, isSessionRevoked } from '@/lib/session-store'
import { getErrorResponse } from '@/lib/utils'
import { NextRequest, NextResponse } from 'next/server'

const HTTP_UNAUTHORIZED_STATUS = 401
const INVALID_REFRESH_TOKEN = 'INVALID REFRESH TOKEN' as const
const ADMIN = 'admin' as const
const USER = 'user' as const
const REFRESH_RATE_LIMIT = 'refresh-rate-limit' as const
const AUTH_REFRESH = 'auth-refresh' as const
const REFRESH_2 = 'refresh' as const
const REFRESH_TOKEN_REQUIRED = 'REFRESH TOKEN REQUIRED' as const
const IS_SESSION_REVOKED = 'isSessionRevoked' as const
const MILLISECONDS_PER_SECOND = 1000
const LIMIT_60 = 60
const LIMIT_3600 = 3600
const CONSUME_REFRESH_TOKEN = 'consumeRefreshToken' as const
const VALID = 'valid' as const
const START_SESSION = 'startSession' as const
const LIMIT_503 = 503
const SESSION_STORE_UNAVAILABLE_2 = 'SESSION_STORE_UNAVAILABLE' as const

function clearRefreshCookies(role: SessionRole): NextResponse {
   const names = sessionCookieNames(role)
   const response = getErrorResponse(
      HTTP_UNAUTHORIZED_STATUS,
      INVALID_REFRESH_TOKEN
   )
   response.cookies.delete(names.access)
   response.cookies.delete({ name: names.refresh, path: names.refreshPath })
   response.cookies.delete(names.loggedIn)
   return response
}

async function accountStillActive(
   role: SessionRole,
   sub: string
): Promise<boolean> {
   if (role === ADMIN) {
      /* The subject has to still *be* an administrator: a demoted operator
         whose row survives must not be able to keep minting access tokens from
         an old refresh cookie. */
      return isAdministrator(sub)
   }

   const user = await prisma.user.findUnique({
      where: { id: sub },
      select: { id: true, isBanned: true },
   })
   return user !== null && !user.isBanned
}

/**
 * Which refresh cookie this request is for.
 *
 * The admin cookie used to win unconditionally, so an operator who was signed in
 * to the panel and also browsed the shop in the same browser could never refresh
 * their *customer* session: every refresh attempt rotated the admin one. The
 * presented access cookie disambiguates when both exist; the admin cookie is
 * only the fallback, because `/admin` is the rarer session.
 */
function chooseRefreshToken(req: NextRequest): {
   rawToken: string | undefined
   fallbackRole: SessionRole
} {
   const adminCookie = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value
   const userCookie = req.cookies.get(USER_REFRESH_COOKIE)?.value

   if (adminCookie && userCookie) {
      const adminAccessPresent = req.cookies.has(
         sessionCookieNames(ADMIN).access
      )
      const userAccessPresent = req.cookies.has(sessionCookieNames(USER).access)

      /* The cookie whose access token is gone is the one that expired. */
      if (userAccessPresent && !adminAccessPresent) {
         return { rawToken: adminCookie, fallbackRole: ADMIN }
      }

      return { rawToken: userCookie, fallbackRole: USER }
   }

   if (adminCookie) return { rawToken: adminCookie, fallbackRole: ADMIN }

   return { rawToken: userCookie, fallbackRole: USER }
}

async function POSTImpl(req: NextRequest) {
   const ipVerdict = await withSessionStore(REFRESH_RATE_LIMIT, () =>
      consume(
         limitKey(AUTH_REFRESH, clientIp(req), REFRESH_2),
         AUTH_VERIFY_IP_POLICY
      )
   )
   if (!ipVerdict.allowed) return tooManyRequests(ipVerdict.retryAfterSeconds)

   const { rawToken, fallbackRole } = chooseRefreshToken(req)

   if (!rawToken) {
      return getErrorResponse(HTTP_UNAUTHORIZED_STATUS, REFRESH_TOKEN_REQUIRED)
   }

   try {
      const claims = await verifyJWT(rawToken)
      const role: SessionRole = claims.role ?? fallbackRole

      const { sub, jti } = claims
      if (!sub || !jti || claims.type !== REFRESH_2) {
         return clearRefreshCookies(role)
      }

      const revoked = await withSessionStore(IS_SESSION_REVOKED, () =>
         isSessionRevoked({ sub, role, jti, iat: claims.iat })
      )
      if (revoked) {
         return clearRefreshCookies(role)
      }

      const nowSeconds = Math.floor(Date.now() / MILLISECONDS_PER_SECOND)
      const remainingTtl = claims.exp
         ? Math.max(LIMIT_60, claims.exp - nowSeconds)
         : LIMIT_3600
      const rotationState = await withSessionStore(CONSUME_REFRESH_TOKEN, () =>
         consumeRefreshToken(jti, { sub, role }, remainingTtl)
      )

      if (rotationState !== VALID) {
         return clearRefreshCookies(role)
      }

      if (!(await accountStillActive(role, sub))) {
         return clearRefreshCookies(role)
      }

      const lifetimeMinutes =
         role === ADMIN ? ADMIN_SESSION_MINUTES : USER_SESSION_MINUTES
      return await withSessionStore(START_SESSION, () =>
         startSession({ sub, role }, lifetimeMinutes)
      )
   } catch (error) {
      /* A shared store that cannot answer is not a bad token: answer 503 and
         keep the cookies, so a Redis blip does not log the shop out. */
      if (isSessionInfrastructureError(error)) {
         return getErrorResponse(LIMIT_503, SESSION_STORE_UNAVAILABLE_2)
      }

      return clearRefreshCookies(fallbackRole)
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
