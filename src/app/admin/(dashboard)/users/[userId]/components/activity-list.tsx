'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { format } from 'date-fns-jalali'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'

const YYYY_MM_DD_HH_MM = 'yyyy/MM/dd HH:mm' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_users_userId_components_activity_list' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The history tab.
 *
 * The rows arrive already loaded and already paged; this component only decides
 * how to phrase one. Two things it deliberately does *not* do:
 *
 * - It never renders `changes` raw. A diff can carry an address, a phone number
 *   or an order total, and dumping JSON into a table cell is how a support
 *   screen ends up copying a customer's personal data into a screenshot. It
 *   renders the *field names* that changed and leaves the values out.
 * - It never hides a row. There is no filter and no collapsing: the trail exists
 *   so someone can read it, and a row that needs a second click to notice is a
 *   row that gets skipped during the investigation it was written for.
 */
export interface ActivityRow {
   id: string
   action: string
   actorId: string
   actorRole: string
   changes: unknown
   metadata: unknown
   createdAt: Date | string
}

/** The actions this panel can produce, and how each one reads in a sentence. */
const ACTION_LABELS = {
   USER_CREATE: 'actionUserCreate',
   USER_INVITE: 'actionUserInvite',
   USER_UPDATE: 'actionUserUpdate',
   USER_BAN: 'actionUserBan',
   USER_UNBAN: 'actionUserUnban',
   USER_ANONYMIZE: 'actionUserAnonymize',
   USER_DELETE: 'actionUserDelete',
   SESSIONS_REVOKE: 'actionSessionsRevoke',
   ROLE_CHANGE: 'actionRoleChange',
} as const

type KnownAction = keyof typeof ACTION_LABELS

const isKnown = (action: string): action is KnownAction =>
   action in ACTION_LABELS

/** The field names a diff touched, for the "what changed" column. */
function changedFields(changes: unknown): string[] {
   if (!changes || typeof changes !== 'object') return []
   const record = changes as Record<string, unknown>
   return Object.keys(record)
}

export function ActivityList({
   rows,
   page,
   total,
   pageSize,
}: Readonly<{
   rows: ActivityRow[]
   page: number
   total: number
   pageSize: number
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const pageCount = Math.max(1, Math.ceil(total / pageSize))

   if (rows.length === 0) {
      return (
         <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t('activityEmpty')}
         </p>
      )
   }

   const formatTabActivityPageLine120 = () => {
      const formatted = `?tab=activity&page=${page - 1}` as const
      return formatted
   }
   const formatTabActivityPageLine128 = () => {
      const formatted = `?tab=activity&page=${page + 1}` as const
      return formatted
   }
   return (
      <div className="space-y-3">
         <ol className="divide-y divide-border rounded-xl border border-border">
            {rows.map((row) => {
               const fields = changedFields(row.changes)
               return (
                  <li
                     key={row.id}
                     className="flex flex-wrap gap-x-3 gap-y-1 p-3 text-sm"
                  >
                     <span className="font-medium">
                        {isKnown(row.action)
                           ? t(ACTION_LABELS[row.action])
                           : row.action}
                     </span>
                     <time
                        className="text-xs text-muted-foreground"
                        dateTime={new Date(row.createdAt).toISOString()}
                     >
                        {format(new Date(row.createdAt), YYYY_MM_DD_HH_MM)}
                     </time>
                     {fields.length > 0 ? (
                        <span className="text-xs text-muted-foreground">
                           {t('activityFields', {
                              fields: fields.join(runtimeT('joinLine95')),
                           })}
                        </span>
                     ) : null}
                  </li>
               )
            })}
         </ol>
         {pageCount > 1 ? (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
               <span>{t('activityPage', { page, total: pageCount })}</span>
               <div className="flex gap-2">
                  {page > 1 ? (
                     <a
                        className="underline underline-offset-2"
                        href={formatTabActivityPageLine120()}
                     >
                        {t('activityNewer')}
                     </a>
                  ) : null}
                  {page < pageCount ? (
                     <a
                        className="underline underline-offset-2"
                        href={formatTabActivityPageLine128()}
                     >
                        {t('activityOlder')}
                     </a>
                  ) : null}
               </div>
            </div>
         ) : null}
      </div>
   )
}
