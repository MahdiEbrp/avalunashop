import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { ContentSettingsForm } from '@/components/content/content-settings-form'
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
   const [document, categories] = await Promise.all([
      readContentDocument(),
      prisma.category.findMany({
         select: { id: true, title: true },
         orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
         take: 200,
      }),
   ])
   return (
      <div dir="rtl" className="space-y-6 py-5">
         <AdminPageHeader
            title="محتوای فروشگاه"
            description="منوها، اطلاعیه زمان‌بندی‌شده، دسته‌بندی‌ها و اطلاعات عمومی بدون نیاز به انتشار نسخه جدید."
         />
         <ContentSettingsForm
            initialDocument={document}
            categories={categories}
         />
      </div>
   )
}
