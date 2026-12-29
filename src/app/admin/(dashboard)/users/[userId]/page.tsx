import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Card, CardContent } from '@/components/admin/ui/card'
import { StatusBadge, userStatusTone } from '@/components/admin/ui/status-badge'
import {
   AUDIT_PAGE_SIZE,
   activityFor,
   activityPageFrom,
   loadRelation,
   loadUser,
} from '@/lib/admin/user-detail'
import { canManageStaffTarget } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { format } from 'date-fns-jalali'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import type { OrderColumn } from '../../orders/components/table'
import { OrderTable } from '../../orders/components/table'
import { ActivityList } from './components/activity-list'
import { AccessSecurityTabs } from './components/customer-access-panel'
import { IdentityCard } from './components/identity-card'
import {
   AddressList,
   PaymentList,
   ReviewList,
} from './components/relation-lists'
import { UserTabs } from './components/tabs'
import { UserForm } from './components/user-form'
import { type UserTab, isUserTab } from './components/user-tabs'

const X_USER_ID = 'x-user-id' as const
const OVERVIEW = 'overview' as const
const P_CONST_FORMATTED_DATE_FO = 'P' as const
const ORDER_NUMBER_ITEM = 'orderNumberItem' as const
const TOMAN = 'toman' as const
const MIDDLE_DOT_SEPARATOR = ' · ' as const
const ORDERS = 'orders' as const
const ACCESS = 'access' as const
const ACTIVITY = 'activity' as const
const ADDRESSES = 'addresses' as const
const PAYMENTS = 'payments' as const
const REVIEWS = 'reviews' as const
const USER = 'User' as const

const USERS_SECTION = 'users' as const

export const dynamic = 'force-dynamic'

const STATUS_BADGE = {
   active: 'success',
   inactive: 'neutral',
   unverified: 'warning',
   banned: 'danger',
} as const

const UserPage = async ({
   params,
   searchParams,
}: {
   params: Promise<{ userId: string }>
   searchParams?: Promise<{ tab?: string; page?: string }>
}) => {
   const [{ userId }, query, t, ordersT, commonT] = await Promise.all([
      params,
      searchParams ?? Promise.resolve({} as { tab?: string; page?: string }),
      getTranslations(MESSAGE_NAMESPACE.adminUsers),
      getTranslations(MESSAGE_NAMESPACE.adminOrders),
      getTranslations(MESSAGE_NAMESPACE.common),
   ])

   const actor = await requireAdminPagePermission(USERS_SECTION)
   const user = await loadUser(userId)

   /* A stale admin link (or a hand-typed id) used to reach the render and blow up
      on `user.orders`; the store-front pages already answer this with a 404. */
   if (!user) notFound()

   const headerBag = await headers()
   const viewerId = headerBag.get(X_USER_ID)

   const isSelf = user.id === viewerId
   const tab = resolveTab(query.tab)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   const status = userStatusTone(user)
   const isAdministrator = user.roles.length > 0

   const actorRoles = await viewerRoles(viewerId)

   const hasPassword =
      tab === ACCESS && !isAdministrator
         ? await customerHasPassword(user.id)
         : false

   /* Seller scope in-page: a site-level account's file does not exist for a
      seller (the API refuses it too; the page must not stream it either). */
   if (sellerScopeBlocked(isSelf, actor.roles, user.roles)) notFound()

   const formattedOrders = formatOrders(user.orders, nf, ordersT, commonT)

   const formatStatusStatus = () => {
      const formatted = `status_${status}` as const
      return formatted
   }
   return (
      <div className="space-y-5 pb-12">
         {/* The name, not «پرونده کاربر»: an administrator opening six files in
            six tabs needs to know which customer each one is without reading
            the body. */}
         <AdminPageHeader
            title={userTitle(user, t('unnamedUser'))}
            description={t('joinedOn', {
               date: format(user.createdAt, P_CONST_FORMATTED_DATE_FO),
            })}
            backHref="/admin/users"
            backLabel={t('backToList')}
         >
            <StatusBadge status={STATUS_BADGE[status]}>
               {t(formatStatusStatus())}
            </StatusBadge>
            {isAdministrator ? (
               <span className="text-xs text-muted-foreground">
                  {user.roles
                     .map((entry) => entry.role.labelKey)
                     .join(MIDDLE_DOT_SEPARATOR)}
               </span>
            ) : null}
         </AdminPageHeader>

         <UserTabs
            active={tab}
            /* `security` is only meaningful on your own file. */
            hideSecurity={!isSelf}
            counts={{
               orders: user._count.orders,
               addresses: user._count.addresses,
               payments: user._count.payments,
               reviews: user._count.productReviews,
            }}
         />

         {tab === OVERVIEW ? (
            <>
               <Card className="p-4">
                  <CardContent className="space-y-4">
                     <UserForm
                        initialData={{
                           name: user.name,
                           email: user.email,
                           phone: user.phone,
                           username: user.username,
                           isCustomer: user.isCustomer,
                           isBanned: user.isBanned,
                        }}
                     />
                  </CardContent>
               </Card>
               <Card className="p-4">
                  <CardContent>
                     <h2 className="mb-3 text-sm font-semibold">
                        {t('identityTitle')}
                     </h2>
                     <IdentityCard user={user} t={(key) => t(key as never)} />
                  </CardContent>
               </Card>
            </>
         ) : null}

         {tab === ORDERS ? (
            <Card className="p-2">
               <CardContent>
                  {user.orders.length === 0 ? (
                     <p className="p-6 text-center text-sm text-muted-foreground">
                        {t('noOrders')}
                     </p>
                  ) : (
                     <OrderTable data={formattedOrders} />
                  )}
                  {user._count.orders > user.orders.length ? (
                     /* The list is bounded to five; the count is the whole
                        history, so the difference is stated rather than
                        silently truncated. */
                     <p className="p-3 text-xs text-muted-foreground">
                        {t('moreOrders', {
                           count: nf.format(
                              user._count.orders - user.orders.length
                           ),
                        })}
                     </p>
                  ) : null}
               </CardContent>
            </Card>
         ) : null}

         {isRelationTab(tab) ? (
            <RelationTab tab={tab} userId={user.id} />
         ) : null}

         <AccessSecurityTabs
            tab={tab}
            isAdministrator={isAdministrator}
            initialRoleIds={user.roles.map((entry) => entry.role.id)}
            userId={user.id}
            isCustomer={user.isCustomer}
            isActive={user.isActive}
            isBanned={user.isBanned}
            username={user.username}
            hasPassword={hasPassword}
            email={user.email}
            isEmailVerified={user.isEmailVerified}
            phone={user.phone}
            isPhoneVerified={user.isPhoneVerified}
            actorRoleIds={actorRoles}
            isSelf={isSelf}
         />

         {tab === ACTIVITY ? (
            <ActivityTab userId={user.id} rawPage={query.page} />
         ) : null}
      </div>
   )
}

const RELATION_TABS = ['addresses', 'payments', 'reviews'] as const

type RelationTabKey = (typeof RELATION_TABS)[number]

const isRelationTab = (tab: UserTab): tab is RelationTabKey =>
   (RELATION_TABS as readonly string[]).includes(tab)

/**
 * Addresses, payments and reviews — read on demand, one tab at a time.
 *
 * They used to be loaded by `loadUser` on every visit to every tab and rendered
 * nowhere (P4.3's note): the query cost was paid by the overview even though the
 * overview does not show an address. Now the tab that needs the rows is the only
 * thing that asks for them, bounded by `RELATION_PAGE_SIZE`.
 *
 * Each of the three is its own bounded query rather than one `include`: a
 * customer with four hundred orders has payments against most of them, and
 * loading all three relations to show one tab is the sort of page that times out
 * on a phone in a support call.
 */
async function RelationTab({
   tab,
   userId,
}: Readonly<{ tab: RelationTabKey; userId: string }>) {
   const result = await loadRelation(prisma, tab, userId)

   return (
      <Card className="p-3">
         <CardContent>
            {result.kind === ADDRESSES ? (
               <AddressList rows={result.rows} />
            ) : null}
            {result.kind === PAYMENTS ? (
               <PaymentList rows={result.rows} />
            ) : null}
            {result.kind === REVIEWS ? <ReviewList rows={result.rows} /> : null}
         </CardContent>
      </Card>
   )
}

/**
 * The viewer's own roles, for the access tab's rank ceiling.
 *
 * `null` (no header) and an empty list both mean «no ceiling information», and
 * the panel treats that as rank 0 — every role disabled. Failing closed here is
 * the same direction the routes fail in.
 */
async function viewerRoles(viewerId: string | null): Promise<string[]> {
   if (!viewerId) return []
   const rows = await prisma.userRole.findMany({
      where: { userId: viewerId },
      select: { roleId: true },
   })
   return rows.map((entry) => entry.roleId)
}

/**
 * The activity tab.
 *
 * Both queries run in one `$transaction` so the count and the page come from the
 * same snapshot: computing the total separately lets a row written between the
 * two calls change the page count under the reader and show an empty "Older"
 * page that looks like deleted history.
 *
 * It is a component rather than inline JSX because it is the only tab that
 * loads anything, and keeping that load out of the page keeps the page's
 * branching readable.
 */
async function ActivityTab({
   userId,
   rawPage,
}: Readonly<{ userId: string; rawPage?: string }>) {
   const page = activityPageFrom(rawPage)
   const [rows, total] = await prisma.$transaction([
      prisma.auditLog.findMany(activityFor(userId, page)),
      prisma.auditLog.count({
         where: { entityType: USER, entityId: userId },
      }),
   ])

   return (
      <Card className="p-4">
         <CardContent>
            <ActivityList
               rows={rows}
               page={page}
               total={total}
               pageSize={AUDIT_PAGE_SIZE}
            />
         </CardContent>
      </Card>
   )
}

export default UserPage

function sellerScopeBlocked(
   isSelf: boolean,
   actorRoles: readonly string[],
   targetRoles: readonly { role: { id: string } }[]
): boolean {
   if (isSelf || targetRoles.length === 0) return false
   return !canManageStaffTarget(
      actorRoles,
      targetRoles.map((entry) => entry.role.id)
   )
}

function formatOrders(
   orders: readonly {
      id: string
      number: number
      createdAt: Date
      payable: number
      isPaid: boolean
      status: OrderColumn['status']
   }[],
   nf: Intl.NumberFormat,
   ordersT: (key: 'orderNumberItem', values: { number: string }) => string,
   commonT: (key: 'toman', values: { amount: string }) => string
): OrderColumn[] {
   return orders.map((order) => {
      const formattedDate = format(order.createdAt, P_CONST_FORMATTED_DATE_FO)
      return {
         id: order.id,
         number: ordersT(ORDER_NUMBER_ITEM, {
            number: nf.format(order.number),
         }),
         date: formattedDate,
         payable: commonT(TOMAN, {
            amount: nf.format(Math.round(order.payable)),
         }),
         isPaid: order.isPaid,
         status: order.status,
         createdAt: formattedDate,
      }
   })
}

function resolveTab(tab: string | undefined): UserTab {
   return isUserTab(tab) ? tab : OVERVIEW
}

function userTitle(
   user: {
      name: string | null
      email: string | null
      phone: string | null
      username?: string | null
   },
   fallback: string
): string {
   /* Username-only customers have neither email nor phone; their sign-in
      name is the title, not «کاربر بی‌نام». */
   return user.name || user.username || user.email || user.phone || fallback
}

/**
 * Whether the customer can sign in with username + password. Presence only,
 * read on the one tab that shows it: the hash itself must not ride along in
 * the shared detail select.
 */
async function customerHasPassword(userId: string): Promise<boolean> {
   const row = await prisma.user.findUnique({
      where: { id: userId },
      select: { customerPasswordHash: true },
   })
   return Boolean(row?.customerPasswordHash)
}
