import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { userStatusTone } from '@/components/admin/ui/status-badge'
import { rolesOf } from '@/lib/admin-scope'
import { rowActionsFor } from '@/lib/admin/user-detail'
import {
   USERS_PAGE_SIZE,
   type UsersSearchParams,
   buildUsersWhere,
   parseUsersQuery,
   usersListArgs,
   usersPageUrl,
} from '@/lib/admin/users'
import {
   SENSITIVE_ROLE_IDS,
   hasPermission,
   isPrimaryAdministrator,
} from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   ShieldCheckIcon,
   UserRoundIcon,
   UserRoundXIcon,
   UsersIcon,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import Link from 'next/link'

import { UsersFilters } from './components/filters'
import { NewUserButton } from './components/new-user-button'
import { SegmentTabs } from './components/segment-tabs'
import { UsersTable } from './components/table'

const USER_ID_HEADER = 'x-user-id' as const
const CONTRACT_USERS = 'users' as const
const WRITE_ACCESS = 'write' as const
const CONTRACT_OWNER = 'owner' as const
const CONTRACT_CUSTOMER = 'customer' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_CUSTOMERS = 'customers' as const
const CONTRACT_OWNERS = 'owners' as const
const CONTRACT_BANNED = 'banned' as const
const STATUS_WARNING = 'warning' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const CONTRACT_ALL = 'all' as const
const PREVIOUS_TRANSLATION_KEY = 'previous' as const
const NEXT_TRANSLATION_KEY = 'next' as const

const USERS_SECTION = 'users' as const
const SELLER_ROLE = 'seller' as const

export const dynamic = 'force-dynamic'
export default async function UsersPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<UsersSearchParams> }>) {
   /* In-page guard, not just the layout: layout+page render in parallel and
      page data can stream behind a layout denial. */
   const actor = await requireAdminPagePermission(USERS_SECTION)
   const params = (await searchParams) ?? {}
   const query = parseUsersQuery(params)
   /* One query for the list and one for its count. The old version ran two
      searches (customers, administrators), merged the rows in JavaScript, sorted
      the merge, and sliced the page out of it — which held the whole table in
      memory and made `take` a lie: it limited each half, not the page. */
   const baseWhere = buildUsersWhere(query)
   /* A seller sees customers and their own staff, never site-level accounts
      (owner/admin/seller) — except themselves. */
   const sellerScoped =
      actor.roles.includes(SELLER_ROLE) && !isPrimaryAdministrator(actor.roles)
   const where = sellerScoped
      ? {
           AND: [
              baseWhere,
              {
                 OR: [
                    { id: actor.id },
                    {
                       roles: {
                          none: { roleId: { in: [...SENSITIVE_ROLE_IDS] } },
                       },
                    },
                 ],
              },
           ],
        }
      : baseWhere
   const listArgs = { ...usersListArgs(query), where }
   const [
      t,
      commonT,
      requestHeaders,
      totalUsers,
      totalAdmins,
      banned,
      total,
      rows,
   ] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminUsers),
      getTranslations(MESSAGE_NAMESPACE.common),
      headers(),
      prisma.user.count({ where: { roles: { none: {} } } }),
      prisma.user.count({ where: { roles: { some: {} } } }),
      prisma.user.count({ where: { isBanned: true } }),
      prisma.user.count({ where }),
      prisma.user.findMany(listArgs),
   ])
   const currentAdmin = requestHeaders.get(USER_ID_HEADER)
   /* What the *reader* may do, decided once. The row menu renders only these;
      every link it produces still hits a route that re-checks. */
   const viewerRoles = currentAdmin ? await rolesOf(currentAdmin) : []
   const canWrite = hasPermission(viewerRoles, CONTRACT_USERS, WRITE_ACCESS)
   const canErase = isPrimaryAdministrator(viewerRoles)
   /* The row's own actions. `view` needs only read, which the page already
      proved by rendering; the rest need `users` write. Erasing a customer is
      the primary-administrator call, because it destroys order history. */
   const data = rows.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      username: user.username,
      createdAt: user.createdAt,
      /* `roles` decides whether the account is an administrator, not
         `isCustomer`: an administrator may carry both labels (D4), and the
         install wizard's owner has `isCustomer: false`, so the flag alone
         would list them as a customer. */
      type: user.roles.length > 0 ? CONTRACT_OWNER : CONTRACT_CUSTOMER,
      orders: user._count.orders,
      status: userStatusTone(user),
      canEdit: user.roles.length === 0 || user.id === currentAdmin,
   }))
   const rowsWithActions = data.map((user) => ({
      ...user,
      actions: rowActionsFor(user, {
         viewerId: currentAdmin,
         canWrite,
         canErase,
      }),
   }))
   const pages = Math.max(1, Math.ceil(total / USERS_PAGE_SIZE))
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle', { count: nf.format(total) })}
            description={t('pageDescription')}
         />
         <AdminStats
            items={[
               {
                  id: CONTRACT_TOTAL,
                  label: t('statsTotal'),
                  value: nf.format(Number(totalUsers) + Number(totalAdmins)),
                  icon: UsersIcon,
               },
               {
                  id: CONTRACT_CUSTOMERS,
                  label: t('statsCustomers'),
                  value: nf.format(totalUsers),
                  icon: UserRoundIcon,
               },
               {
                  id: CONTRACT_OWNERS,
                  label: t('statsAdmins'),
                  value: nf.format(totalAdmins),
                  icon: ShieldCheckIcon,
               },
               {
                  id: CONTRACT_BANNED,
                  label: t('statsBanned'),
                  value: nf.format(banned),
                  tone: STATUS_WARNING,
                  icon: UserRoundXIcon,
               },
            ]}
         />
         <div className="flex flex-wrap justify-end gap-2 ps-1">
            {canWrite ? <NewUserButton canCreateAdmin={canErase} /> : null}
            <ExportMenu
               count={total}
               params={{
                  ...(query.q ? { q: query.q } : {}),
                  ...(query.type ? { type: query.type } : {}),
               }}
               endpoint="/api/admin/users/export"
               filename="users.csv"
               formats={[CONTRACT_XLSX, CONTRACT_CSV_SEMICOLON, CONTRACT_CSV]}
               label={t('exportCsv', { count: nf.format(total) })}
            />
         </div>
         <SegmentTabs
            active={query.type ?? CONTRACT_ALL}
            counts={{
               all: Number(totalUsers) + Number(totalAdmins),
               customers: totalUsers,
               admins: totalAdmins,
               banned,
            }}
            search={query.q}
         />
         <UsersFilters />
         <UsersTable
            data={rowsWithActions}
            hasActiveFilters={Boolean(query.q || query.type)}
         />
         <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
               {t('pageOf', {
                  page: nf.format(query.page),
                  totalPages: nf.format(pages),
               })}
            </span>
            <div className="flex gap-2">
               {query.page > 1 ? (
                  <Link
                     className="rounded-lg border px-3 py-2"
                     href={usersPageUrl(params, query.page - 1)}
                  >
                     {commonT(PREVIOUS_TRANSLATION_KEY)}
                  </Link>
               ) : (
                  <span
                     aria-disabled="true"
                     className="rounded-lg border px-3 py-2 text-muted-foreground/60"
                  >
                     {commonT(PREVIOUS_TRANSLATION_KEY)}
                  </span>
               )}
               {query.page < pages ? (
                  <Link
                     className="rounded-lg border px-3 py-2"
                     href={usersPageUrl(params, query.page + 1)}
                  >
                     {commonT(NEXT_TRANSLATION_KEY)}
                  </Link>
               ) : (
                  <span
                     aria-disabled="true"
                     className="rounded-lg border px-3 py-2 text-muted-foreground/60"
                  >
                     {commonT(NEXT_TRANSLATION_KEY)}
                  </span>
               )}
            </div>
         </div>
      </div>
   )
}
