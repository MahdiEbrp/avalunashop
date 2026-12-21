import prisma from '@/lib/prisma'

import { ProductForm } from '../[productId]/components/product-form'

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function NewProductPage() {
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
