import { visibleSettingsNav } from '@/lib/admin/settings-nav'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import type { ReactNode } from 'react'

const CURRENT_PAGE_ARIA = 'page' as const

/** Server-rendered settings navigation. Roles only control link visibility. */
export async function SettingsLayout({
   children,
   currentPath,
   roles,
}: Readonly<{
   children: ReactNode
   currentPath: string
   roles: readonly string[]
}>) {
   const t = await getTranslations(MESSAGE_NAMESPACE.adminSettings)
   const groups = visibleSettingsNav(roles)
   return (
      <div className="grid min-w-0 gap-6 lg:grid-cols-4" dir="rtl">
         <nav aria-label={t('settingsNavAria')} className="min-w-0">
            {/* Mobile: one horizontally scrollable pill row. The groups
                themselves must be rows too — a group rendered as a column
                stacked its items into several rows, pushed the last
                destinations off-screen and clipped their labels. */}
            <div className="scrollbar-none flex max-w-full gap-2 overflow-x-auto pb-2 lg:sticky lg:top-4 lg:block lg:space-y-4 lg:overflow-visible">
               {groups.map((group) => (
                  <div
                     key={group.id}
                     className="flex shrink-0 gap-2 lg:block lg:space-y-1"
                  >
                     <h2 className="hidden px-3 text-xs font-bold text-muted-foreground lg:block">
                        {t(group.titleKey)}
                     </h2>
                     {group.items.map((item) => (
                        <Link
                           key={item.href}
                           href={item.href}
                           aria-current={
                              currentPath === item.href
                                 ? CURRENT_PAGE_ARIA
                                 : undefined
                           }
                           className="flex shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-xs text-foreground hover:bg-secondary aria-[current=page]:bg-secondary aria-[current=page]:font-bold lg:whitespace-normal"
                        >
                           {t(item.titleKey)}
                        </Link>
                     ))}
                  </div>
               ))}
            </div>
         </nav>
         <div className="min-w-0 lg:col-span-3">{children}</div>
      </div>
   )
}
