import { requireAdminPagePermission } from '@/lib/require-admin-page'

import { BrandForm } from '../[brandId]/components/brand-form'

export const dynamic = 'force-dynamic'

export default async function NewBrandPage() {
   await requireAdminPagePermission('brands')
   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <BrandForm initialData={null} />
         </div>
      </div>
   )
}
