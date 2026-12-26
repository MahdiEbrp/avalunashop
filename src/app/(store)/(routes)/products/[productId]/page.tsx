import prisma from '@/lib/prisma'
import { productPath, productQuery } from '@/lib/product-url'
import { notFound, permanentRedirect } from 'next/navigation'

const PUBLISHED_STATUS = 'PUBLISHED' as const

export { generateMetadata } from './product-page'
export const dynamic = 'force-dynamic'

/** Keep previously indexed URLs and bookmarks working with a permanent redirect. */
export default async function LegacyProductPage({
   params,
   searchParams,
}: Readonly<{
   params: Promise<{ productId: string }>
   searchParams?: Promise<Record<string, string | string[] | undefined>>
}>) {
   const { productId } = await params
   const product = await prisma.product.findFirst({
      where: { id: productId, status: PUBLISHED_STATUS },
      select: { title: true, slug: true },
   })
   if (!product) notFound()
   permanentRedirect(
      productPath(productId, product.title, product.slug) +
         productQuery((await searchParams) ?? {})
   )
}
