import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { ContentSettingsForm } from '@/components/content/content-settings-form'
import { getEditablePageDefaults } from '@/lib/editable-page-defaults'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor } from '@/lib/require-permission'
import { readContentDocument } from '@/lib/storefront-content'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
export default async function StoreContentSettingsPage() {
   const actor = await adminActor(
      new Request('https://internal/admin/settings/content', {
         headers: await headers(),
      })
   )
   if (!actor || !isPrimaryAdministrator(actor.roles)) notFound()
   const [document, categories, pageDefaults] = await Promise.all([
      readContentDocument(),
      prisma.category.findMany({
         select: { id: true, title: true },
         orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
         take: 200,
      }),
      getEditablePageDefaults(),
   ])
   return (
      <div dir="rtl" className="space-y-6 py-5">
         <AdminPageHeader
            title="محتوای فروشگاه"
            description="چیدمان صفحهٔ اصلی، صفحات و FAQ، منوها، اطلاعیهٔ زمان‌بندی‌شده و اطلاعات عمومی؛ بدون نیاز به انتشار نسخهٔ جدید."
         />
         <ContentSettingsForm
            initialDocument={document}
            categories={categories}
            pageDefaults={pageDefaults}
         />
      </div>
   )
}
