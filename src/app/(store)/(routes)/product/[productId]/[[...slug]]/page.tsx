import prisma from '@/lib/prisma'
import { productPath, productQuery, productSlug } from '@/lib/product-url'
import { notFound, permanentRedirect } from 'next/navigation'

import ProductPage from '../../../products/[productId]/product-page'

export { generateMetadata } from '../../../products/[productId]/product-page'
export const dynamic = 'force-dynamic'

export default async function CanonicalProductPage({
   params,
   searchParams,
}: Readonly<{
   params: Promise<{ productId: string; slug?: string[] }>
   searchParams?: Promise<Record<string, string | string[] | undefined>>
}>) {
   const { productId, slug } = await params
   const product = await prisma.product.findFirst({
      where: { id: productId, status: 'PUBLISHED' },
      select: { title: true },
   })
   if (!product) notFound()
   if (slug?.length !== 1 || slug[0] !== productSlug(product.title)) {
      permanentRedirect(
         productPath(productId, product.title) +
            productQuery((await searchParams) ?? {})
      )
   }
   return ProductPage({ params: Promise.resolve({ productId }) })
}
