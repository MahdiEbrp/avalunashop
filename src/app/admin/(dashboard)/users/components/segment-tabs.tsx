'use client'

import type { UserSegment } from '@/lib/admin/users'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

const PAGE = 'page' as const
const ALL_IF_ID_ALL_NEXT_D = 'all' as const
const TYPE = 'type' as const
const ADMIN_USERS = '/admin/users' as const

/**
 * The four segments, as links rather than a control with state.
 *
 * They are `<Link>`s because the page is server-rendered from the URL: a tab
 * click is a navigation, and a client state variable would put the page in two
 * sources of truth — the URL the server reads, and the state the browser shows.
 * The back button is the test of that decision.
 */
const TABS: { id: UserSegment | 'all'; countKey: keyof Counts }[] = [
   { id: 'all', countKey: 'all' },
   { id: 'customer', countKey: 'customers' },
   { id: 'admin', countKey: 'admins' },
   { id: 'banned', countKey: 'banned' },
]

export interface Counts {
   all: number
   customers: number
   admins: number
   banned: number
}

export function SegmentTabs({
   active,
   counts,
   search,
}: Readonly<{
   active: UserSegment | 'all'
   counts: Counts
   /** The current `q`, so a tab keeps the search the operator typed. */
   search?: string
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const params = useSearchParams()

   const hrefFor = (id: UserSegment | 'all') => {
      const next = new URLSearchParams(params.toString())
      /* Switching segment resets to page 1: page 4 of "all" is not page 4 of
         "admins", and keeping it lands on an empty page. */
      next.delete(PAGE)
      if (id === ALL_IF_ID_ALL_NEXT_D) next.delete(TYPE)
      else next.set(TYPE, id)
      const query = next.toString()
      const formatAdminUsersQuery = () => {
         const formatted = `/admin/users?${query}` as const
         return formatted
      }
      return query ? formatAdminUsersQuery() : ADMIN_USERS
   }

   return (
      <nav
         aria-label={t('segmentsLabel')}
         className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1"
      >
         {TABS.map((tab) => {
            const isActive = tab.id === active
            const formatSegmentTabId = () => {
               const formatted = `segment_${tab.id}` as const
               return formatted
            }
            return (
               <Link
                  key={tab.id}
                  href={hrefFor(tab.id)}
                  aria-current={isActive ? PAGE : undefined}
                  className={[
                     'flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors',
                     isActive
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-secondary/60',
                  ].join(' ')}
               >
                  {t(formatSegmentTabId())}
                  <span
                     className={[
                        'rounded-md px-1.5 text-2xs tabular-nums',
                        isActive
                           ? 'bg-primary-foreground/20'
                           : 'bg-secondary text-muted-foreground',
                     ].join(' ')}
                  >
                     {new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                        counts[tab.countKey]
                     )}
                  </span>
               </Link>
            )
         })}
         {search ? (
            <span className="ms-auto self-center px-2 text-2xs text-muted-foreground">
               {t('searchingFor', { query: search })}
            </span>
         ) : null}
      </nav>
   )
}
