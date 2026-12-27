import { productCatalogInclude } from '@/lib/admin-product-responses'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { notFound } from 'next/navigation'

import { ProductForm } from './components/product-form'

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function ProductPage({
   params,
}: Readonly<{
   params: Promise<{ productId: string }>
}>) {
   await requireAdminPagePermission('products')
   const { productId } = await params

   const product = await prisma.product.findUnique({
      where: {
         id: productId,
      },
      /* Full catalog payload (options, variants, attribute values, status) —
         the wizard's specs & variants step hydrates from it. */
      include: productCatalogInclude,
   })

   if (!product) notFound()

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
               initialData={product}
            />
         </div>
      </div>
   )
}
