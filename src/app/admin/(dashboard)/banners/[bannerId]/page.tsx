import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { notFound } from 'next/navigation'

import { BannerForm } from '../components/banner-form'

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

const Page = async ({ params }: { params: Promise<{ bannerId: string }> }) => {
   await requireAdminPagePermission('banners')
   const { bannerId } = await params

   const [banner, categories] = await Promise.all([
      prisma.banner.findUnique({
         where: { id: bannerId },
         include: { categories: true },
      }),
      prisma.category.findMany({
         select: { id: true, title: true, parentId: true },
         orderBy: [{ sortOrder: SORT_ASCENDING }, { title: SORT_ASCENDING }],
      }),
   ])

   if (!banner) notFound()

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <AdminPageHeader
               title={banner.label}
               backHref="/admin/banners"
               backLabel="بازگشت به بنرها"
            />
            <BannerForm initialData={banner} categories={categories} />
         </div>
      </div>
   )
}

export default Page
