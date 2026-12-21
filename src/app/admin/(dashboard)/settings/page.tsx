import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { rolesOf } from '@/lib/admin-scope'
import { visibleSettingsNav } from '@/lib/admin/settings-nav'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { Settings2 } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import Link from 'next/link'

const USER_ID_HEADER = 'x-user-id' as const

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
   const [t, requestHeaders] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminSettings),
      headers(),
   ])
   const currentAdmin = requestHeaders.get(USER_ID_HEADER)
   const roles = currentAdmin ? await rolesOf(currentAdmin) : []
   const groups = visibleSettingsNav(roles)
   return (
      <div className="min-w-0 max-w-full space-y-6 py-5 sm:py-6" dir="rtl">
         <AdminPageHeader
            title={t('title')}
            description={t('hubDescription')}
         />
         {groups.length === 0 ? (
            <AdminEmptyState
               variant="restricted"
               icon={Settings2}
               title={t('noSections')}
            />
         ) : (
            groups.map((group) => (
               <section key={group.id} className="space-y-3">
                  <h2 className="text-base font-bold text-foreground">
                     {t(group.titleKey)}
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                     {group.items.map((item) => (
                        <Link
                           key={item.href}
                           href={item.href}
                           className="group flex min-w-0 items-start gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-secondary"
                        >
                           <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                              <item.icon className="size-5" aria-hidden />
                           </span>
                           <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-foreground">
                                 {t(item.titleKey)}
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                 {t(item.descriptionKey)}
                              </span>
                           </span>
                        </Link>
                     ))}
                  </div>
               </section>
            ))
         )}
      </div>
   )
}
