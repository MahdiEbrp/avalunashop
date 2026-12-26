import { type SessionRole, verifyJWT } from '@/lib/jwt'
import { highestRank } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { ADMIN_TOKEN_COOKIE, USER_TOKEN_COOKIE } from '@/lib/session'
import { withSessionStore } from '@/lib/session-errors'
import { isSessionRevoked } from '@/lib/session-store'

const ADMIN = 'admin' as const
const USER = 'user' as const
const REFRESH = 'refresh' as const
const IS_SESSION_REVOKED = 'isSessionRevoked' as const

export interface SessionIdentityUser {
   id: string
   name: string | null
   email: string | null
   phone: string | null
   isCustomer: boolean
   roles: string[]
}

export interface UnifiedSessionIdentity {
   customer: SessionIdentityUser | null
   admin: SessionIdentityUser | null
}

interface VerifiedSubject {
   sub: string
   role: SessionRole
}

async function verifyAccessToken(
   token: string | undefined,
   expectedRole: SessionRole
): Promise<VerifiedSubject | null> {
   if (!token) return null

   let claims
   try {
      claims = await verifyJWT(token)
   } catch {
      return null
   }

   const role: SessionRole = claims.role ?? USER
   if (!claims.sub || claims.type === REFRESH || role !== expectedRole) {
      return null
   }

   const revoked = await withSessionStore(IS_SESSION_REVOKED, () =>
      isSessionRevoked({
         sub: claims.sub,
         role,
         jti: claims.jti,
         iat: claims.iat,
      })
   )
   return revoked ? null : { sub: claims.sub, role }
}

async function loadIdentityUser(
   subject: VerifiedSubject | null
): Promise<SessionIdentityUser | null> {
   if (!subject) return null

   const user = await prisma.user.findUnique({
      where: { id: subject.sub },
      select: {
         id: true,
         name: true,
         email: true,
         phone: true,
         isCustomer: true,
         isActive: true,
         isBanned: true,
         roles: { select: { roleId: true } },
      },
   })
   if (!user?.isActive || user.isBanned) return null

   const roles = user.roles.map((entry) => entry.roleId)
   if (subject.role === ADMIN && highestRank(roles) === 0) return null
   if (subject.role === USER && !user.isCustomer) return null

   return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      isCustomer: user.isCustomer,
      roles,
   }
}

/**
 * One identity, two deliberately separate session namespaces.
 *
 * The customer (`user`, 30 days, SameSite=Lax) and staff (`admin`, 8 hours,
 * SameSite=Strict) cookies are not merged: a customer OTP must never mint a
 * panel session, and an install-wizard owner with `isCustomer: false` must
 * not silently gain a storefront account. What is unified is *awareness* —
 * every surface asks this helper who is signed in on either door, so an
 * operator browsing the shop is recognised instead of being offered
 * «ورود / ثبت‌نام» again.
 *
 * Both access tokens are verified (signature, type, role, revocation) and
 * the account is re-read, so a demoted/deactivated/banned staffer stops
 * being presented as signed in immediately. Session-store infrastructure
 * errors propagate: an outage must not be rendered as a logout.
 */
export async function getUnifiedSessionIdentity(cookies: {
   get: (name: string) => { value: string } | undefined
}): Promise<UnifiedSessionIdentity> {
   const [customerSubject, adminSubject] = await Promise.all([
      verifyAccessToken(cookies.get(USER_TOKEN_COOKIE)?.value, USER),
      verifyAccessToken(cookies.get(ADMIN_TOKEN_COOKIE)?.value, ADMIN),
   ])

   if (customerSubject && customerSubject.sub === adminSubject?.sub) {
      const user = await loadIdentityUser(adminSubject)
      return {
         customer: user?.isCustomer ? user : null,
         admin: user,
      }
   }

   const [customer, admin] = await Promise.all([
      loadIdentityUser(customerSubject),
      loadIdentityUser(adminSubject),
   ])
   return { customer, admin }
}

export function parseCookieHeader(header: string | null): Map<string, string> {
   const cookies = new Map<string, string>()
   if (!header) return cookies

   for (const part of header.split(';')) {
      const eq = part.indexOf('=')
      if (eq <= 0) continue
      const name = part.slice(0, eq).trim()
      const value = part.slice(eq + 1).trim()
      if (name && value) cookies.set(name, value)
   }
   return cookies
}
