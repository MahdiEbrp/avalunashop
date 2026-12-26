import prisma from '@/lib/prisma'
import {
   isCanonicalProductSlug,
   productPath,
   productQuery,
} from '@/lib/product-url'
import { notFound, permanentRedirect } from 'next/navigation'

import ProductPage from '../../../products/[productId]/product-page'

const PUBLISHED_STATUS = 'PUBLISHED' as const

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
      where: { id: productId, status: PUBLISHED_STATUS },
      select: { title: true, slug: true },
   })
   if (!product) notFound()
   if (!isCanonicalProductSlug(slug, product.title, product.slug)) {
      permanentRedirect(
         productPath(productId, product.title, product.slug) +
            productQuery((await searchParams) ?? {})
      )
   }
   return ProductPage({ params: Promise.resolve({ productId }) })
}
