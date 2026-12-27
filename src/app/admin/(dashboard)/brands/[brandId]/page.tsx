import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { notFound } from 'next/navigation'

import { BrandForm } from './components/brand-form'

export const dynamic = 'force-dynamic'

const BrandPage = async ({
   params,
}: {
   params: Promise<{ brandId: string }>
}) => {
   await requireAdminPagePermission('brands')
   const { brandId } = await params

   const brand = await prisma.brand.findUnique({
      where: {
         id: brandId,
      },
   })

   if (!brand) notFound()

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <BrandForm initialData={brand} />
         </div>
      </div>
   )
}

export default BrandPage
