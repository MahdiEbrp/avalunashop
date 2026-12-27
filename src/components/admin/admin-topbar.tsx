'use client'

import { Button } from '@/components/admin/ui/button'
import { NotificationBell } from '@/components/notifications/notification-center'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { ChevronLeft, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as React from 'react'

import { AdminMobileNav } from './mobile-nav'
import { ADMIN_NAV_ROUTES } from './nav-routes'

const ROOT_PATH = '/' as const
const PAIR_COUNT = 2
const LIMIT_2 = -2
const PAGE = 'page' as const
const K_CONST_LABEL_SET_LABEL = '⌘K' as const
const CTRL_K = 'Ctrl K' as const

/** One-level admin pages outside the nav, by segment → adminNav key. */
const KNOWN_SEGMENTS: Record<string, string> = { account: 'account' }

/** Label for a path segment, falling back to the raw segment. */
function useCrumbs(pathname: string) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminNav)

   return React.useMemo(() => {
      const segments = pathname.split(ROOT_PATH).filter(Boolean)
      const crumbs: { href: string; label: string }[] = [
         { href: '/admin', label: t('home') },
      ]

      /* A detail route (`/admin/orders/123`) shows its section then stops;
         the id is noise in a 56px bar. */
      const section = ADMIN_NAV_ROUTES.slice(1).find((route) => {
         const formatRouteHref = () => {
            const formatted = `${route.href}/` as const
            return formatted
         }
         return (
            pathname === route.href || pathname.startsWith(formatRouteHref())
         )
      })

      if (section) {
         crumbs.push({ href: section.href, label: t(section.key as never) })
      }

      /* A one-level route under `/admin` that the nav does not know about:
         `/admin/reports` shows «گزارش‌ها» as the second crumb. Deeper paths
         belong to a section and stop at it. */
      const onlySegment =
         segments.length === PAIR_COUNT ? segments[1] : undefined
      if (section === undefined && onlySegment !== undefined) {
         /* Known one-level pages carry a Persian label (`account` →
            «حساب من»); anything else falls back to the raw segment. */
         const known = KNOWN_SEGMENTS[onlySegment]
         crumbs.push({
            href: pathname,
            label: known ? t(known as never) : decodeURIComponent(onlySegment),
         })
      }

      return crumbs.slice(LIMIT_2)
   }, [pathname, t])
}

/**
 * The slim bar above the content: breadcrumb, global search, notifications.
 *
 * There used to be a two-row 100px header carrying the logo, ten nav items,
 * the theme toggle and logout. The nav now lives in the sidebar, so all that
 * is left here is orientation and search.
 */
export function AdminTopbar({
   onOpenSearch,
   user,
   visibleSections,
}: Readonly<{
   onOpenSearch?: () => void
   user?: { name: string | null; email: string | null }
   visibleSections?: string[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminNav)
   const pathname = usePathname()
   const crumbs = useCrumbs(pathname)
   const shortcut = useShortcutLabel()

   return (
      <div className="bg-background/85 sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border px-4 backdrop-blur-xl sm:px-6 lg:px-8">
         <AdminMobileNav user={user} visibleSections={visibleSections} />

         <nav
            aria-label={t('breadcrumbAria')}
            className="flex min-w-0 items-center gap-1 text-xs"
         >
            {crumbs.map((crumb, index) => {
               const last = index === crumbs.length - 1
               return (
                  <React.Fragment key={crumb.href}>
                     {index > 0 ? (
                        <ChevronLeft
                           className="text-muted-foreground/60 size-3.5 shrink-0"
                           aria-hidden
                        />
                     ) : null}
                     <Link
                        href={crumb.href}
                        aria-current={last ? PAGE : undefined}
                        className={cn(
                           'truncate rounded-sm px-1 py-0.5 transition-colors',
                           last
                              ? 'text-foreground font-medium'
                              : 'text-muted-foreground hover:text-foreground'
                        )}
                     >
                        {crumb.label}
                     </Link>
                  </React.Fragment>
               )
            })}
         </nav>

         <div className="ms-auto flex items-center gap-2">
            <NotificationBell
               endpoint="/api/admin/order-notifications"
               centerHref="/admin/order-notifications"
            />
            <Button
               variant="outline"
               size="sm"
               type="button"
               onClick={onOpenSearch}
               /* The label is `hidden` below `sm`, which removes it from the
                  accessibility tree — so without this the search button was
                  announced as just "button" on a phone. */
               aria-label={t('searchEverywhere')}
               className="text-muted-foreground hover:bg-secondary hover:text-foreground flex h-9 w-9 cursor-pointer items-center justify-center gap-2 rounded-sm border border-input bg-transparent px-0 text-xs font-normal transition-colors sm:w-64 sm:justify-start sm:px-3"
            >
               <Search className="size-4 shrink-0" aria-hidden />
               <span className="hidden truncate sm:inline">
                  {t('searchEverywhere')}
               </span>
               {/* The shortcut adapts to the platform: `⌘K` is meaningless on
                  Windows, and the palette listens for Ctrl there. */}
               <kbd className="text-muted-foreground bg-secondary ms-auto hidden rounded border border-border px-1.5 py-0.5 font-mono text-xs sm:inline">
                  {shortcut}
               </kbd>
            </Button>
         </div>
      </div>
   )
}

/**
 * The palette's shortcut label for this platform.
 *
 * The value comes from `navigator`, which the server does not have, so it is
 * resolved in a `useEffect` and not in render. Reading it during render is a
 * hydration mismatch: the server emits `⌘K`, a Windows browser renders
 * `Ctrl K`, React throws the server tree away and re-renders the whole shell.
 * The first frame is `⌘K` for everyone — one frame of a hint, and then the
 * platform's own spelling.
 */
function useShortcutLabel() {
   const [label, setLabel] = React.useState<string>(K_CONST_LABEL_SET_LABEL)

   React.useEffect(() => {
      /* `startTransition` keeps the correction off the critical path; it is a
         label, not a layout change, so it must not block a paint. */
      React.startTransition(() => {
         setLabel(
            /Mac|iPhone|iPad|iPod/iu.test(navigator.userAgent)
               ? K_CONST_LABEL_SET_LABEL
               : CTRL_K
         )
      })
   }, [])

   return label
}
