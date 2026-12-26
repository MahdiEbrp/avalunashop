import prisma from '@/lib/prisma'
import { productPath } from '@/lib/product-url'
import { absoluteUrl } from '@/lib/site-url'

const PUBLISHED_2 = 'PUBLISHED' as const
const PRODUCTS = '/products' as const
const BLOG = '/blog' as const
const TERMS = '/terms' as const
const SHIPPING = '/shipping' as const
const RETURNS = '/returns' as const
const CONTACT = '/contact' as const
const ROOT_PATH = '/' as const

export const dynamic = 'force-dynamic'

/* Every entry is absolute. `process.env.NEXT_PUBLIC_URL` used to be read here
   directly and was undefined in production, so the whole sitemap advertised
   `undefined/products/…`. */
export default async function sitemap() {
   const productRows = await prisma.product.findMany({
      where: { status: PUBLISHED_2 },
      select: { id: true, title: true, slug: true, updatedAt: true },
   })
   const products = productRows.map(({ id, title, slug, updatedAt }) => ({
      url: absoluteUrl(productPath(id, title, slug)),
      lastModified: updatedAt,
   }))

   const now = new Date()
   const blogRows = await prisma.blog.findMany({
      where: {
         isPublished: true,
         OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
      },
   })
   const blogs = blogRows.map(({ slug, updatedAt }) => {
      const formatBlogSlug = () => {
         const formatted = `/blog/${slug}` as const
         return formatted
      }
      return {
         url: absoluteUrl(formatBlogSlug()),
         lastModified: updatedAt,
      }
   })

   const routes = ['', PRODUCTS, BLOG, TERMS, SHIPPING, RETURNS, CONTACT].map(
      (route) => ({
         url: absoluteUrl(route || ROOT_PATH),
         lastModified: new Date().toISOString(),
      })
   )

   return [...routes, ...products, ...blogs]
}
