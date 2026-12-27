import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'

import { ProductForm } from '../[productId]/components/product-form'

const CONTRACT_PRODUCTS = 'products' as const

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function NewProductPage() {
   await requireAdminPagePermission(CONTRACT_PRODUCTS)
   const [categories, brands] = await Promise.all([
      prisma.category.findMany({ orderBy: { title: SORT_ASCENDING } }),
      prisma.brand.findMany({ orderBy: { title: SORT_ASCENDING } }),
   ])

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <ProductForm
               categories={categories}
               brands={brands}
               initialData={null}
            />
         </div>
      </div>
   )
}
