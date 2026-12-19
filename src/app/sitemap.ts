import prisma from '@/lib/prisma'
import { productPath } from '@/lib/product-url'
import { absoluteUrl } from '@/lib/site-url'

export const dynamic = 'force-dynamic'

/* Every entry is absolute. `process.env.NEXT_PUBLIC_URL` used to be read here
   directly and was undefined in production, so the whole sitemap advertised
   `undefined/products/…`. */
export default async function sitemap() {
   const productRows = await prisma.product.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true, title: true, updatedAt: true },
   })
   const products = productRows.map(({ id, title, updatedAt }) => ({
      url: absoluteUrl(productPath(id, title)),
      lastModified: updatedAt,
   }))

   const now = new Date()
   const blogRows = await prisma.blog.findMany({
      where: {
         isPublished: true,
         OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
      },
   })
   const blogs = blogRows.map(({ slug, updatedAt }) => ({
      url: absoluteUrl(`/blog/${slug}`),
      lastModified: updatedAt,
   }))

   const routes = [
      '',
      '/products',
      '/blog',
      '/terms',
      '/shipping',
      '/returns',
      '/contact',
   ].map((route) => ({
      url: absoluteUrl(route || '/'),
      lastModified: new Date().toISOString(),
   }))

   return [...routes, ...products, ...blogs]
}
