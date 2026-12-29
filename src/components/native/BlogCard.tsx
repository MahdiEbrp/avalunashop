import { Button } from '@/components/ui/button'
import { excerptOf } from '@/lib/excerpt'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ArrowLeftIcon, ClockIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

const BLOG_PATH_PREFIX = '/blog/'
const MAX_TAGS = 3

const jalaliDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
   day: 'numeric',
   month: 'long',
   year: 'numeric',
})

export interface BlogPost {
   title: string
   image: string | null
   slug: string
   description?: string | null
   categories?: string[]
   keywords?: string[]
   content?: string | null
   publishedAt?: Date | string | null
   createdAt?: Date | string | null
   author?: { name: string | null; avatar?: string | null } | null
}

export function blogReadingMinutes(content: string | null | undefined) {
   const words = (content ?? '').split(/\s+/).filter(Boolean).length
   return Math.max(1, Math.ceil(words / 200))
}

export function BlogPostCard({ post }: Readonly<{ post: BlogPost }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.blogCard)
   const { title, image, slug, author, description } = post
   const href = `${BLOG_PATH_PREFIX}${slug}`
   const category = post.categories?.[0]
   const tags = (post.keywords ?? []).slice(0, MAX_TAGS)
   const dateValue = post.publishedAt ?? post.createdAt
   const date = dateValue ? new Date(dateValue) : null
   const minutes = blogReadingMinutes(post.content).toLocaleString('fa-IR')
   const initial = author?.name?.trim().charAt(0)
   const showInitial = !author?.avatar && Boolean(initial)

   return (
      <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition motion-safe:hover:-translate-y-0.5 hover:shadow-md">
         <Link
            href={href}
            className="relative block aspect-video w-full overflow-hidden bg-muted"
         >
            {image ? (
               <Image
                  className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"
                  src={image}
                  alt={t('imageAlt')}
                  fill
                  sizes="(min-width: 1000px) 30vw, 50vw"
               />
            ) : null}
            {category ? (
               <span className="absolute start-3 top-3 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground shadow-sm">
                  {category}
               </span>
            ) : null}
         </Link>
         <div className="flex flex-1 flex-col gap-2 p-4">
            <h3 className="line-clamp-2 text-base font-bold leading-7 text-foreground">
               <Link href={href}>{title}</Link>
            </h3>
            {description ? (
               <p className="line-clamp-3 text-sm leading-6 text-muted-foreground">
                  {excerptOf(description)}
               </p>
            ) : null}
            {tags.length > 0 ? (
               <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                     <span
                        key={tag}
                        className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                     >
                        #{tag}
                     </span>
                  ))}
               </div>
            ) : null}
            <div className="mt-auto flex items-center gap-2 pt-2 text-xs text-muted-foreground">
               {author?.avatar ? (
                  <span className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-muted">
                     <Image
                        src={author.avatar}
                        alt=""
                        fill
                        sizes="28px"
                        className="object-cover"
                     />
                  </span>
               ) : null}
               {showInitial ? (
                  <span
                     aria-hidden="true"
                     className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground"
                  >
                     {initial}
                  </span>
               ) : null}
               <span className="min-w-0 flex-1 truncate">
                  {author?.name ? (
                     <span className="font-medium text-foreground">
                        {author.name}
                     </span>
                  ) : null}
                  {date ? (
                     <span>
                        {author?.name ? ' • ' : ''}
                        <time dateTime={date.toISOString()}>
                           {jalaliDate.format(date)}
                        </time>
                     </span>
                  ) : null}
               </span>
               <span className="inline-flex shrink-0 items-center gap-1">
                  <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('readingTime', { minutes })}
               </span>
            </div>
            <Button asChild className="mt-1 min-h-11 w-full">
               <Link href={href}>
                  {t('readMore')}
                  <ArrowLeftIcon aria-hidden="true" />
               </Link>
            </Button>
         </div>
      </article>
   )
}
