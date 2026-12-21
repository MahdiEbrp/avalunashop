import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { ContentSettingsForm } from '@/components/content/content-settings-form'
import { contentTab } from '@/lib/content-tabs'
import { getEditablePageDefaults } from '@/lib/editable-page-defaults'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor } from '@/lib/require-permission'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { readContentDocument } from '@/lib/storefront-content'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

const HTTPS_INTERNAL_ADMIN_SETTINGS_CONTENT =
   'https://internal/admin/settings/content' as const
const SORT_ASCENDING = 'asc' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_settings_content_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const dynamic = 'force-dynamic'
export default async function StoreContentSettingsPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<{ tab?: string }>
}>) {
   const actor = await adminActor(
      new Request(HTTPS_INTERNAL_ADMIN_SETTINGS_CONTENT, {
         headers: await headers(),
      })
   )
   if (!actor || !isPrimaryAdministrator(actor.roles)) notFound()
   const [document, categories, pageDefaults] = await Promise.all([
      readContentDocument(),
      prisma.category.findMany({
         select: { id: true, title: true },
         orderBy: [{ sortOrder: SORT_ASCENDING }, { title: SORT_ASCENDING }],
         take: 200,
      }),
      getEditablePageDefaults(),
   ])
   const resolvedSearchParams = await searchParams
   const requestedTab = resolvedSearchParams?.tab
   return (
      <SettingsLayout currentPath="/admin/settings/content" roles={actor.roles}>
         <div dir="rtl" className="space-y-6 py-5">
            <AdminPageHeader
               title={runtimeT('titleLine40')}
               description={runtimeT('descriptionLine41')}
            />
            <ContentSettingsForm
               initialTab={contentTab(requestedTab)}
               initialDocument={document}
               categories={categories}
               pageDefaults={pageDefaults}
            />
         </div>
      </SettingsLayout>
   )
}
