import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { readHomeShortcutSettings } from '@/lib/home-shortcut-settings'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor } from '@/lib/require-permission'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { ShortcutSettingsForm } from './shortcut-settings-form'

export const dynamic = 'force-dynamic'

export default async function ShortcutSettingsPage() {
   const actor = await adminActor(
      new Request('https://internal/admin/settings/shortcuts', {
         headers: await headers(),
      })
   )
   if (!actor || !isPrimaryAdministrator(actor.roles)) notFound()
   const [t, categories, settings] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminShortcuts),
      prisma.category.findMany({
         where: { parentId: null, isActive: true },
         select: { id: true, title: true, image: true, sortOrder: true },
         orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }, { id: 'asc' }],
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
