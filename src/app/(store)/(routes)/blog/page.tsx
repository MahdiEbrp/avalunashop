import { BlogPostCard } from '@/components/native/BlogCard'
import { Button } from '@/components/ui/button'
import prisma from '@/lib/prisma'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

const LIMIT_10000 = 10_000
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.blog)
   return { title: t('metaTitle'), description: t('metaDescription') }
}

export default async function Index({
   searchParams,
}: Readonly<{
   searchParams?: Promise<{ page?: string }>
}>) {
   const params = await searchParams
   const rawPage = params?.page
   const parsed = Number(rawPage)
   const page =
      Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= LIMIT_10000
         ? parsed
         : 1
   const pageSize = 24
   const now = new Date()
   const publicationFilter = {
      isPublished: true,
      OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
   }
   const [t, blogs] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.blog),
      prisma.blog.findMany({
         where: publicationFilter,
         include: { author: { select: { name: true, avatar: true } } },
         orderBy: [{ createdAt: SORT_DESCENDING }, { slug: SORT_ASCENDING }],
         skip: (page - 1) * pageSize,
         take: pageSize + 1,
      }),
   ])

   const formatBlogPagePage_1 = () => {
      const formatted = `/blog?page=${page - 1}` as const
      return formatted
   }
   const formatBlogPagePage_1_2 = () => {
      const formatted = `/blog?page=${page + 1}` as const
      return formatted
   }
   return (
      <div className="flex flex-col border-border">
         <h3 className="mb-6 text-2xl font-bold tracking-normal md:text-4xl">
            {t('heading')}
         </h3>
         <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {blogs.slice(0, pageSize).map((post) => (
               <BlogPostCard key={post.slug} post={post} />
            ))}
         </div>
         <nav aria-label={t('pagination')} className="mt-6 flex gap-3">
            {page > 1 && (
               <Button variant="outline" asChild>
                  <Link href={formatBlogPagePage_1()}>{t('previous')}</Link>
               </Button>
            )}
            {blogs.length > pageSize && page < LIMIT_10000 && (
               <Button variant="outline" asChild>
                  <Link href={formatBlogPagePage_1_2()}>{t('next')}</Link>
               </Button>
            )}
         </nav>
      </div>
   )
}
