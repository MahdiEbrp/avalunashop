import MDXComponents from '@/components/native/mdx/MDXComponents'
import { Separator } from '@/components/native/separator'
import prisma from '@/lib/prisma'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { MDXRemote } from 'next-mdx-remote'
import { serialize } from 'next-mdx-remote/serialize'
import { unstable_cache } from 'next/cache'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

const BLOG_MDX_V1 = 'blog-mdx-v1' as const
const BLOG_MDX = 'blog-mdx' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const

type BlogWithAuthor = Awaited<ReturnType<typeof loadBlog>>
type MdxDocument = Awaited<ReturnType<typeof serialize>>

function loadBlog(slug: string) {
   const now = new Date()
   return prisma.blog.findFirst({
      where: {
         slug,
         isPublished: true,
         OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
      },
      include: { author: { select: { name: true } } },
   })
}

// Cache by content rather than slug: an external edit is visible immediately
// while unchanged MDX does not need to be compiled on each dynamic request.
const compileMdx = unstable_cache(
   (content: string) =>
      serialize(content, { blockJS: true, blockDangerousJS: true }),
   [BLOG_MDX_V1],
   { revalidate: 3600, tags: [BLOG_MDX] }
)

export const dynamic = 'force-dynamic'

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
      include: { author: { select: { name: true } } },
      orderBy: [{ createdAt: SORT_DESCENDING }, { slug: SORT_ASCENDING }],
      take: 3,
   })

   const mdx = await compileMdx(blog.content ?? '')

   return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
         <Content blog={blog} mdx={mdx} />
         <Recomendations recommendations={recommendations} />
      </div>
   )
}

function Content({
   blog,
   mdx,
}: Readonly<{
   blog: NonNullable<BlogWithAuthor>
   mdx: MdxDocument
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.blog)
   const { title } = blog

   return (
      <div className="rounded-lg bg-card p-6 text-justify text-card-foreground md:col-span-3">
         <h1 className="mb-1 text-3xl font-medium">{title}</h1>
         <p className="mt-2 text-sm font-medium text-muted-foreground">
            {t('magazineSubtitle')}
         </p>
         <Separator />
         <MDXRemote lazy {...mdx} components={MDXComponents} />
      </div>
   )
}

function Recomendations({
   recommendations,
}: Readonly<{
   recommendations: {
      slug: string
      title: string
      image: string | null
      author: { name: string | null } | null
   }[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.blog)

   return (
      <div className="col-span-1">
         {recommendations.map(
            (rec: {
               slug: string
               title: string
               image: string | null
               author: { name: string | null } | null
            }) => {
               const { slug, author, title, image } = rec

               const formatBlogSlug = () => {
                  const formatted = `/blog/${slug}` as const
                  return formatted
               }
               return (
                  <div key={slug} className="mb-4 w-full">
                     <Link href={formatBlogSlug()}>
                        <div className="w-full rounded-lg border border-border bg-card">
                           <div className="relative h-40 w-full bg-muted">
                              {image ? (
                                 <Image
                                    className="rounded-t-lg object-cover"
                                    src={image}
                                    alt={t('coverImageAlt')}
                                    fill
                                    sizes="(min-width: 1000px) 30vw, 50vw"
                                 />
                              ) : null}
                           </div>
                           <div className="p-5">
                              <div className="w-full">
                                 <h5 className="mb-3 text-justify font-medium tracking-normal text-foreground dark:text-white">
                                    {title}
                                 </h5>
                                 <p className="block text-sm text-foreground dark:text-muted-foreground">
                                    <span>{author?.name}</span>
                                 </p>
                              </div>
                           </div>
                        </div>
                     </Link>
                  </div>
               )
            }
         )}
      </div>
   )
}
