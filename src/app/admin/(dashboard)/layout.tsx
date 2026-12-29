import { AdminSidebar } from '@/components/admin/admin-sidebar'
import { getSessionUserForLayout } from '@/components/admin/session-user'
import { verifyJWT } from '@/lib/jwt'
import { hasPermission, highestRank, visibleSections } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActorById } from '@/lib/require-permission'
import { getSeoCriticalCount } from '@/lib/seo-audit'
import { ADMIN_TOKEN_COOKIE, USER_TOKEN_COOKIE } from '@/lib/session'
import { isSessionRevoked } from '@/lib/session-store'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { AdminShell } from './shell'

const USER_ID_HEADER = 'x-user-id' as const
const USER_ROLE_HEADER = 'x-user-role' as const
const ADMIN_ROLE = 'admin' as const
const CONTRACT_REFRESH = 'refresh' as const
const ROUTE_ADMIN_LOGIN_PATH = '/admin/login' as const
const CONTRACT_PENDINGPAYMENT = 'PendingPayment' as const
const ORDERS = 'orders' as const
const SEO = 'seo' as const
const READ = 'read' as const

async function verifyAdminLayoutAccess(): Promise<{
   ok: boolean
   sub?: string
}> {
   const [headerStore, cookieStore] = await Promise.all([headers(), cookies()])

   /* The proxy always forwards both headers, so a role without an id means the
      request did not come through it and must fall through to the token path. */
   const proxiedSub = headerStore.get(USER_ID_HEADER)
   if (headerStore.get(USER_ROLE_HEADER) === ADMIN_ROLE && proxiedSub) {
      return { ok: true, sub: proxiedSub }
   }

   const token =
      cookieStore.get(ADMIN_TOKEN_COOKIE)?.value ??
      cookieStore.get(USER_TOKEN_COOKIE)?.value
   if (!token) return { ok: false }

   try {
      const claims = await verifyJWT(token)
      if (
         !claims.sub ||
         claims.role !== ADMIN_ROLE ||
         claims.type === CONTRACT_REFRESH
      ) {
         return { ok: false }
      }
      if (
         await isSessionRevoked({
            sub: claims.sub,
            role: ADMIN_ROLE,
            jti: claims.jti,
            iat: claims.iat,
         })
      ) {
         return { ok: false }
      }
      return { ok: true, sub: claims.sub }
   } catch {
      return { ok: false }
   }
}

export default async function DashboardLayout({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   const access = await verifyAdminLayoutAccess()

   if (!access.ok || !access.sub) {
      redirect(ROUTE_ADMIN_LOGIN_PATH)
   }

   /* A live token is not a live account. Roles, `isActive` and `isBanned`
      are re-read here so a demoted, deactivated or banned staffer loses the
      panel on the next request, not at token expiry — the section layouts
      then decide which parts of it this actor may see. */
   const actor = await adminActorById(access.sub)
   if (!actor || highestRank(actor.roles) === 0) {
      redirect(ROUTE_ADMIN_LOGIN_PATH)
   }

   /* A profile failure must not blank the panel: the name is decoration and
      the shell is what the operator came for. */
   const [user, pendingOrders, seoCritical] = await Promise.all([
      getSessionUserForLayout(access.sub),
      /* The count behind the sidebar pill. It lived in the sidebar's props with
         a `= 0` default and nothing ever passed it, so the badge could not
         appear however many orders were waiting. Counted here, in the layout
         that already runs on every admin page, rather than in each screen.
         A failure is not worth failing the shell over: the pill is a hint.
         Staff without the orders section do not get the count at all. */
      hasPermission(actor.roles, ORDERS, READ)
         ? prisma.order
              .count({ where: { status: CONTRACT_PENDINGPAYMENT } })
              .catch(() => 0)
         : Promise.resolve(0),
      hasPermission(actor.roles, SEO, READ)
         ? getSeoCriticalCount().catch(() => 0)
         : Promise.resolve(0),
   ])

   return (
      <AdminShell
         user={user}
         visibleSections={visibleSections(actor.roles)}
         sidebar={
            <AdminSidebar
               user={user}
               pendingOrders={pendingOrders}
               seoCritical={seoCritical}
               visibleSections={visibleSections(actor.roles)}
            />
         }
      >
         {children}
      </AdminShell>
   )
}
