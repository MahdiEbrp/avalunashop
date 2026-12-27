'use client'

import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'

import { USER_TABS, type UserTab } from './user-tabs'

const OVERVIEW = 'overview' as const
const TAB_NEXT_DELETE_TAB = 'tab' as const
const SECURITY = 'security' as const
const PAGE = 'page' as const

/**
 * The tab bar itself. They are links, because the server decides what to
 * render from the URL. A client-side tab state would mean the first paint
 * shows the "overview" and only then swaps — which is visible, and makes a
 * deep link to "orders" impossible.
 */
export function UserTabs({
   active,
   counts,
   hideSecurity = false,
}: Readonly<{
   active: UserTab
   counts: Partial<Record<UserTab, number>>
   /** True for someone else's file: the security tab acts on the viewer. */
   hideSecurity?: boolean
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const params = useSearchParams()
   const pathname = usePathname()

   const hrefFor = (tab: UserTab) => {
      const next = new URLSearchParams(params.toString())
      /* The overview is the default, so it is the absence of `tab` — one URL
         per page, not two that render the same thing. */
      if (tab === OVERVIEW) {
         next.delete(TAB_NEXT_DELETE_TAB)
      } else {
         next.set(TAB_NEXT_DELETE_TAB, tab)
      }
      const query = next.toString()
      const formatPathnameQuery = () => {
         const formatted = `${pathname}?${query}` as const
         return formatted
      }
      return query ? formatPathnameQuery() : pathname
   }

   return (
      <nav
         aria-label={t('tabsLabel')}
         className="flex flex-wrap gap-1 border-b border-border"
      >
         {USER_TABS.filter((tab) => !(hideSecurity && tab === SECURITY)).map(
            (tab) => {
               const isActive = tab === active
               const count = counts[tab]
               const formatTabTab = () => {
                  const formatted = `tab_${tab}` as const
                  return formatted
               }
               return (
                  <Link
                     key={tab}
                     href={hrefFor(tab)}
                     aria-current={isActive ? PAGE : undefined}
                     className={[
                        'border-b-2 px-3 py-2 text-sm transition-colors',
                        isActive
                           ? 'border-primary font-semibold text-foreground'
                           : 'border-transparent text-muted-foreground hover:text-foreground',
                     ].join(' ')}
                  >
                     {t(formatTabTab())}
                     {typeof count === 'number' ? (
                        <span className="ms-1.5 rounded-md bg-secondary px-1.5 text-2xs tabular-nums text-muted-foreground">
                           {new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                              count
                           )}
                        </span>
                     ) : null}
                  </Link>
               )
            }
         )}
      </nav>
   )
}
