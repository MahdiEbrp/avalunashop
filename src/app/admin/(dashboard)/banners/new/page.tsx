import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { BannerForm } from '../components/banner-form'

export const dynamic = 'force-dynamic'
const SORT_ASCENDING = 'asc'

export default async function NewBannerPage() {
   await requireAdminPagePermission('banners')
   const t = await getTranslations(MESSAGE_NAMESPACE.adminBanners)
   const categories = await prisma.category.findMany({
      select: { id: true, title: true, parentId: true },
      orderBy: [{ sortOrder: SORT_ASCENDING }, { title: SORT_ASCENDING }],
   })

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <AdminPageHeader
               title={t('newBanner')}
               backHref="/admin/banners"
               backLabel="بازگشت به بنرها"
            />
            <BannerForm initialData={null} categories={categories} />
         </div>
      </div>
   )
}
