import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { readHomeShortcutSettings } from '@/lib/home-shortcut-settings'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor } from '@/lib/require-permission'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { ShortcutSettingsForm } from './shortcut-settings-form'

const INTERNAL_HTTPS_INTERNAL_ADMIN_SETTINGS_SHORTCUTS_URL =
   'https://internal/admin/settings/shortcuts' as const
const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function ShortcutSettingsPage() {
   const actor = await adminActor(
      new Request(INTERNAL_HTTPS_INTERNAL_ADMIN_SETTINGS_SHORTCUTS_URL, {
         headers: await headers(),
      })
   )
   if (!actor || !isPrimaryAdministrator(actor.roles)) notFound()
   const [t, categories, settings] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminShortcuts),
      prisma.category.findMany({
         where: { parentId: null, isActive: true },
         select: { id: true, title: true, image: true, sortOrder: true },
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { title: SORT_ASCENDING },
            { id: SORT_ASCENDING },
         ],
         take: 200,
      }),
      readHomeShortcutSettings(),
   ])
   return (
      <SettingsLayout
         currentPath="/admin/settings/shortcuts"
         roles={actor.roles}
      >
         <div dir="rtl" className="space-y-6 py-5">
            <AdminPageHeader
               title={t('title')}
               description={t('description')}
            />
            <ShortcutSettingsForm
               categories={categories}
               initialSettings={settings}
            />
         </div>
      </SettingsLayout>
   )
}
