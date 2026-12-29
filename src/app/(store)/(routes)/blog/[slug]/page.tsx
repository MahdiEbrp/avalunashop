import { type BlogPost, BlogPostCard } from '@/components/native/BlogCard'
import ArticleToc from '@/components/native/mdx/ArticleToc'
import {
   type ArticleHeading,
   createMDXComponents,
   extractHeadings,
} from '@/components/native/mdx/MDXComponents'
import { Separator } from '@/components/native/separator'
import prisma from '@/lib/prisma'
import { stripShopBrandSuffix } from '@/lib/product-seo'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { useTranslations } from 'next-intl'
/* The default next-mdx-remote entry is a client component (it calls
   useState for its lazy mode); rendering it from this server component
   crashed production with a null React dispatcher. The /rsc entry
   compiles and renders on the server. */
import { compileMDX } from 'next-mdx-remote/rsc'
import Image from 'next/image'
import { notFound } from 'next/navigation'

const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const

type BlogWithAuthor = Awaited<ReturnType<typeof loadBlog>>

function loadBlog(slug: string) {
   const now = new Date()
   return prisma.blog.findFirst({
      where: {
         slug,
         isPublished: true,
         OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
      },
      include: { author: { select: { name: true, avatar: true } } },
   })
}

export const dynamic = 'force-dynamic'

export async function generateMetadata({
   params,
}: Readonly<{ params: Promise<{ slug: string }> }>): Promise<Metadata> {
   const { slug } = await params
   const blog = await loadBlog(slug)
   if (!blog) return {}
   return {
      title: stripShopBrandSuffix(blog.title),
      description: blog.description ?? undefined,
      openGraph: {
         title: stripShopBrandSuffix(blog.title),
         description: blog.description ?? undefined,
         images: blog.image ? [blog.image] : undefined,
      },
   }
}

export default async function Blog({
   params,
}: Readonly<{
   params: Promise<{ slug: string }>
}>) {
   const { slug } = await params

   const blog = await loadBlog(slug)

   if (!blog) {
      notFound()
   }

   const recommendations = await prisma.blog.findMany({
      where: {
         slug: { not: slug },
         isPublished: true,
         OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }],
      },
      include: { author: { select: { name: true, avatar: true } } },
      orderBy: [{ createdAt: SORT_DESCENDING }, { slug: SORT_ASCENDING }],
      take: 3,
   })

   const headings = extractHeadings(blog.content ?? '')
   const showToc = headings.length >= 2

   const { content } = await compileMDX({
      source: blog.content ?? '',
      options: { blockJS: true, blockDangerousJS: true },
      components: createMDXComponents(headings),
   })

   /* With no other posts the recommendations column rendered as a
      large empty area beside/below the article; only reserve the
      sidebar when there is something to put in it. */
   if (!showToc && recommendations.length === 0) {
      return (
         <div className="mx-auto w-full max-w-3xl">
            <Content blog={blog} content={content} headings={[]} />
         </div>
      )
   }

   return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
         <Content
            blog={blog}
            content={content}
            headings={showToc ? headings : []}
         />
         <div className="col-span-1 hidden md:block">
            <div className="sticky top-24 space-y-4">
               {showToc ? <TocCard headings={headings} /> : null}
               {recommendations.length > 0 ? (
                  <Recomendations recommendations={recommendations} />
               ) : null}
            </div>
         </div>
         {recommendations.length > 0 ? (
            <div className="md:hidden">
               <Recomendations recommendations={recommendations} />
            </div>
         ) : null}
      </div>
   )
}

const jalaliDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
   day: 'numeric',
   month: 'long',
   year: 'numeric',
})

function readingMinutes(content: string | null) {
   const words = (content ?? '').split(/\s+/).filter(Boolean).length
   return Math.max(1, Math.ceil(words / 200))
}

function TocCard({ headings }: Readonly<{ headings: ArticleHeading[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.blog)
   return <ArticleToc headings={headings} title={t('inThisArticle')} />
}

function Content({
   blog,
   content,
   headings,
}: Readonly<{
   blog: NonNullable<BlogWithAuthor>
   content: React.ReactNode
   headings: ArticleHeading[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.blog)
   const { title, image, description, categories, author } = blog
   const publishedOn = blog.publishedAt ?? blog.createdAt
   const minutes = readingMinutes(blog.content).toLocaleString('fa-IR')

   return (
      <article className="rounded-2xl border border-border/60 bg-card p-6 text-start text-card-foreground shadow-sm md:col-span-3 md:p-10">
         {(categories ?? []).length > 0 ? (
            <div className="mb-4 flex flex-wrap gap-2">
               {categories.map((category) => (
                  <span
                     key={category}
                     className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground"
                  >
                     {category}
                  </span>
               ))}
            </div>
         ) : null}
         <h1 className="text-3xl font-bold leading-snug md:text-4xl">
            {title}
         </h1>
         {description ? (
            <p className="mt-3 leading-8 text-muted-foreground">
               {description}
            </p>
         ) : null}
         <p className="mt-4 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            {author?.name ? (
               <span className="font-medium text-foreground">
                  {author.name}
               </span>
            ) : null}
            {publishedOn ? <span>{jalaliDate.format(publishedOn)}</span> : null}
            <span>{t('readingTime', { minutes })}</span>
         </p>
         {image ? (
            <div className="relative mt-6 aspect-video w-full overflow-hidden rounded-2xl bg-muted">
               <Image
                  className="object-cover"
                  src={image}
                  alt={t('coverImageAlt')}
                  fill
                  priority
                  sizes="(min-width: 1000px) 60vw, 100vw"
               />
            </div>
         ) : null}
         {headings.length > 0 ? (
            <div className="mt-6 md:hidden">
               <TocCard headings={headings} />
            </div>
         ) : null}
         <Separator />
         <div>{content}</div>
      </article>
   )
}

function Recomendations({
   recommendations,
}: Readonly<{ recommendations: BlogPost[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.blog)

   return (
      <aside>
         <h2 className="mb-3 text-lg font-bold">{t('relatedArticles')}</h2>
         <div className="grid gap-4">
            {recommendations.map((rec) => (
               <BlogPostCard key={rec.slug} post={rec} />
            ))}
         </div>
      </aside>
   )
}
