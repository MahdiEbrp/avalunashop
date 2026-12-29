'use client'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import { StatusBadge, userStatusTone } from '@/components/admin/ui/status-badge'
import { ControlInput } from '@/components/ui/control-input'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import hardcodeMessages from '@/message/fa.json'
import { SearchXIcon, UsersIcon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Link from 'next/link'
import * as React from 'react'

import { BulkBar } from './bulk-bar'
import { type UserRowAction, UserRowMenu } from './row-menu'

const NUMERIC = 'numeric' as const
const VALUE_2_DIGIT = '2-digit' as const
const VIEW = 'view' as const
const EDIT = 'edit' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const SELECT = 'select' as const
const EMPTY_VALUE_MARKER = '—' as const
const OWNER = 'owner' as const
const SUCCESS = 'success' as const
const NEUTRAL = 'neutral' as const
const BANNED = 'banned' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_users_components_table' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface UserColumn {
   id: string
   name: string | null
   email: string | null
   phone: string | null
   username?: string | null
   type: 'owner' | 'customer'
   orders: number | null
   /** Derived on the server so the table does not need the three flags. */
   status: ReturnType<typeof userStatusTone>
   createdAt: Date
   canEdit: boolean
   /** What the *reader* may do; computed on the server. */
   actions: UserRowAction[]
}

/** `۱۴۰۳/۰۵/۱۲` — the calendar the rest of the panel uses. */
const dateFormatter = new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE, {
   year: NUMERIC,
   month: VALUE_2_DIGIT,
   day: VALUE_2_DIGIT,
   timeZone: TEHRAN_TIME_ZONE,
})

function StatusCell({ item }: Readonly<{ item: UserColumn }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const formatStatusLine63 = () => {
      const formatted = `status_${item.status}` as const
      return formatted
   }
   return (
      <StatusBadge status={USER_STATUS_BADGE[item.status]} dot>
         {t(formatStatusLine63())}
      </StatusBadge>
   )
}

/**
 * The three user states map onto `StatusBadge`'s five tones here, once, so the
 * desktop table and the mobile card cannot disagree about what "banned" looks
 * like.
 */
/** Whether a row offers at least one action that changes the account. */
function canBeChanged(actions: UserRowAction[]): boolean {
   return actions.some((action) => action !== VIEW && action !== EDIT)
}

const USER_STATUS_BADGE = {
   active: 'success',
   inactive: 'neutral',
   unverified: 'warning',
   banned: 'danger',
} as const
export function UsersTable({
   data,
   hasActiveFilters = false,
}: Readonly<{ data: UserColumn[]; hasActiveFilters?: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)

   /* Selected ids, as a set-like array. Kept here rather than in the page
      because the checkboxes are here; the bar is rendered alongside the table so
      it can reach them.

      A row is selectable when the reader may *change* it, not merely open it.
      `view` is on every row, so testing `actions.length > 0` selected everything
      — including accounts whose only other action is `edit` on the reader's own
      row, which the bulk route would then refuse one by one after the operator
      had picked forty. */
   const [selected, setSelected] = React.useState<string[]>([])
   const selectable = data.filter((item) => canBeChanged(item.actions))
   /* Page/filter changes swap `data` under a mounted table (soft
      navigation), and ids picked on the previous page used to stay selected
      invisibly — the bulk bar then acted on rows nobody could see. Only
      ids still on screen count. */
   const visibleSelected = selected.filter((id) =>
      selectable.some((item) => item.id === id)
   )
   const allSelected =
      selectable.length > 0 &&
      selectable.every((item) => visibleSelected.includes(item.id))

   const toggle = (id: string) => {
      setSelected((current) =>
         current.includes(id)
            ? current.filter((entry) => entry !== id)
            : [...current, id]
      )
   }

   const toggleAll = () => {
      setSelected(allSelected ? [] : selectable.map((item) => item.id))
   }
   if (data.length === 0)
      return (
         <AdminEmptyState
            icon={hasActiveFilters ? SearchXIcon : UsersIcon}
            title={hasActiveFilters ? t('noMatches') : t('empty')}
            variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
            action={
               hasActiveFilters ? (
                  <Button asChild size="sm" variant="outline">
                     <Link href="/admin/users">{t('filterClear')}</Link>
                  </Button>
               ) : undefined
            }
         />
      )
   return (
      <>
         <div className="hidden max-w-full min-w-0 overflow-x-auto rounded-xl border border-border bg-card md:block">
            <table className="w-full min-w-200 text-sm">
               <thead className="bg-secondary/50 text-2xs font-semibold text-muted-foreground">
                  <tr>
                     {[
                        SELECT,
                        t('colName'),
                        t('colType'),
                        t('colStatus'),
                        t('colEmail'),
                        t('colPhone'),
                        t('colUsername'),
                        t('colJoined'),
                        t('colOrders'),
                        t('colActions'),
                     ].map((heading) => (
                        <th
                           key={heading}
                           scope="col"
                           className={
                              heading === t('colActions')
                                 ? 'sticky end-0 z-10 w-24 min-w-24 border-s border-border bg-secondary px-3 py-2.5 text-start'
                                 : 'px-3 py-2.5 text-start'
                           }
                        >
                           {heading === SELECT ? (
                              <ControlInput
                                 type="checkbox"
                                 aria-label={t('bulkSelectAll')}
                                 checked={allSelected}
                                 disabled={selectable.length === 0}
                                 onChange={toggleAll}
                              />
                           ) : (
                              heading
                           )}
                        </th>
                     ))}
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {data.map((item) => {
                     const formatItemTypeItemIdLine174 = () => {
                        const formatted = `${item.type}:${item.id}` as const
                        return formatted
                     }
                     return (
                        <tr
                           key={formatItemTypeItemIdLine174()}
                           className="group hover:bg-muted/30"
                        >
                           <td className="px-3 py-3">
                              {canBeChanged(item.actions) ? (
                                 <ControlInput
                                    type="checkbox"
                                    aria-label={t('bulkSelectRow', {
                                       name:
                                          item.name ||
                                          item.username ||
                                          item.email ||
                                          item.id,
                                    })}
                                    checked={visibleSelected.includes(item.id)}
                                    onChange={() => {
                                       toggle(item.id)
                                    }}
                                 />
                              ) : null}
                           </td>
                           <td className="max-w-48 px-3 py-3 font-semibold">
                              <span
                                 className="block truncate"
                                 title={item.name || undefined}
                              >
                                 {item.name ||
                                    item.username ||
                                    EMPTY_VALUE_MARKER}
                              </span>
                           </td>
                           <td className="px-3 py-3">
                              <Badge
                                 tone={item.type === OWNER ? SUCCESS : NEUTRAL}
                              >
                                 {t(item.type)}
                              </Badge>
                           </td>
                           <td className="px-3 py-3">
                              <StatusCell item={item} />
                           </td>
                           <td className="max-w-56 px-3 py-3">
                              <span
                                 className="block truncate"
                                 title={item.email || undefined}
                              >
                                 {item.email || EMPTY_VALUE_MARKER}
                              </span>
                           </td>
                           <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                              {item.phone || EMPTY_VALUE_MARKER}
                           </td>
                           <td
                              className="px-3 py-3 whitespace-nowrap"
                              dir="ltr"
                           >
                              {item.username || EMPTY_VALUE_MARKER}
                           </td>
                           <td className="px-3 py-3 whitespace-nowrap tabular-nums text-muted-foreground">
                              {dateFormatter.format(item.createdAt)}
                           </td>
                           <td className="px-3 py-3">
                              <OrderLink item={item} />
                           </td>
                           <td className="sticky end-0 z-10 w-24 min-w-24 border-s border-border bg-card group-hover:bg-secondary px-3 py-3">
                              <UserRowMenu
                                 id={item.id}
                                 type={item.type}
                                 isBanned={item.status === BANNED}
                                 actions={item.actions}
                              />
                           </td>
                        </tr>
                     )
                  })}
               </tbody>
            </table>
         </div>
         <div className="min-w-0 space-y-3 md:hidden">
            {data.map((item) => {
               const formatItemTypeItemIdLine230 = () => {
                  const formatted = `${item.type}:${item.id}` as const
                  return formatted
               }
               return (
                  <article
                     key={formatItemTypeItemIdLine230()}
                     className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4"
                  >
                     <div className="flex items-center justify-between gap-2">
                        <h3 className="min-w-0 flex-1 truncate font-semibold">
                           {item.name || item.username || EMPTY_VALUE_MARKER}
                        </h3>
                        {canBeChanged(item.actions) ? (
                           <ControlInput
                              type="checkbox"
                              aria-label={t('bulkSelectRow', {
                                 name:
                                    item.name ||
                                    item.username ||
                                    item.email ||
                                    item.id,
                              })}
                              checked={visibleSelected.includes(item.id)}
                              onChange={() => {
                                 toggle(item.id)
                              }}
                           />
                        ) : null}
                        <Badge tone={item.type === OWNER ? SUCCESS : NEUTRAL}>
                           {t(item.type)}
                        </Badge>
                     </div>
                     <p className="text-sm break-all text-muted-foreground">
                        {item.username || item.email || EMPTY_VALUE_MARKER}
                        {runtimeT('textLine234')}
                        {item.phone || EMPTY_VALUE_MARKER}
                     </p>
                     <div className="flex flex-wrap items-center gap-2">
                        <StatusCell item={item} />
                        <span className="text-xs tabular-nums text-muted-foreground">
                           {dateFormatter.format(item.createdAt)}
                        </span>
                     </div>
                     <OrderLink item={item} />
                     <UserRowMenu
                        id={item.id}
                        type={item.type}
                        isBanned={item.status === BANNED}
                        actions={item.actions}
                     />
                  </article>
               )
            })}
         </div>
         <BulkBar
            selectedIds={visibleSelected}
            onClear={() => {
               setSelected([])
            }}
         />
      </>
   )
}
function OrderLink({ item }: Readonly<{ item: UserColumn }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   if (item.type === OWNER) return <span>{runtimeT('textLine263')}</span>
   const formatAdminOrdersUserIdLine287 = () => {
      const formatted =
         `/admin/orders?userId=${encodeURIComponent(item.id)}` as const
      return formatted
   }
   return (
      <Link
         className="text-primary underline"
         href={formatAdminOrdersUserIdLine287()}
      >
         {t('ordersBadge', {
            count: new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
               item.orders ?? 0
            ),
         })}
      </Link>
   )
}
