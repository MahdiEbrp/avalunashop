import { Button } from '@/components/ui/button'
import { SectionHeader } from '@/components/ui/section-header'
import {
   ARTICLE_FEATURED_SIZES,
   ARTICLE_STANDARD_SIZES,
   DATE_MONTH_LONG,
   DATE_PART_NUMERIC,
   STOREFRONT_MESSAGE_NAMESPACE,
   STORE_LOCALE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import type { MagArticle } from '@/types/home'
import { ArrowLeftIcon, ClockIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

const MAX_TAGS = 3
const TAG_PREFIX = '#'

const jalaliDate = new Intl.DateTimeFormat(STORE_LOCALE, {
   year: DATE_PART_NUMERIC,
   month: DATE_MONTH_LONG,
   day: DATE_PART_NUMERIC,
})

/** «مجله آوالونا» magazine rail — fed by the published `Blog` table. */
export function MagSection({
   articles,
   title,
   seeAllLabel,
   seeAllHref,
   ariaLabel,
   className,
}: Readonly<{
   articles: MagArticle[]
   title: string
   seeAllLabel?: string
   seeAllHref?: string
   ariaLabel: string
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   if (articles.length === 0) return null

   return (
      <section aria-label={ariaLabel} className={className}>
         <SectionHeader
            title={title}
            actionLabel={seeAllLabel}
            actionHref={seeAllHref}
         />
         <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {articles.map((article, index) => (
               <article
                  key={article.slug}
                  className={cn(
                     'group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition motion-safe:hover:-translate-y-0.5 hover:shadow-md',
                     index === 0 && 'sm:col-span-2 sm:row-span-2 lg:col-span-2'
                  )}
               >
                  <Link
                     href={article.href}
                     className={cn(
                        'relative block w-full overflow-hidden bg-secondary',
                        index === 0 ? 'aspect-video' : 'aspect-wide'
                     )}
                  >
                     {article.image ? (
                        <Image
                           src={article.image}
                           alt={article.title}
                           fill
                           sizes={
                              index === 0
                                 ? ARTICLE_FEATURED_SIZES
                                 : ARTICLE_STANDARD_SIZES
                           }
                           className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"
                        />
                     ) : null}
                     {article.category ? (
                        <span className="absolute start-3 top-3 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground shadow-sm">
                           {article.category}
                        </span>
                     ) : null}
                  </Link>
                  <span className="flex flex-1 flex-col gap-1.5 p-3">
                     <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        {article.authorName ? (
                           <span className="font-medium text-foreground">
                              {article.authorName}
                           </span>
                        ) : null}
                        <time
                           dateTime={article.publishedAt}
                           className="tabular-nums"
                        >
                           {jalaliDate.format(new Date(article.publishedAt))}
                        </time>
                        {article.readingMinutes ? (
                           <span className="inline-flex items-center gap-1">
                              <ClockIcon
                                 className="h-3.5 w-3.5"
                                 aria-hidden="true"
                              />
                              {t('readingTime', {
                                 minutes:
                                    article.readingMinutes.toLocaleString(
                                       STORE_LOCALE
                                    ),
                              })}
                           </span>
                        ) : null}
                     </span>
                     <span
                        className={cn(
                           'line-clamp-2 font-bold leading-6 text-foreground',
                           index === 0
                              ? 'text-sm md:text-base'
                              : 'text-xs md:text-sm'
                        )}
                     >
                        {article.title}
                     </span>
                     {article.description ? (
                        <span className="line-clamp-2 text-2xs leading-5 text-muted-foreground">
                           {article.description}
                        </span>
                     ) : null}
                     {(article.keywords ?? []).length > 0 ? (
                        <span className="flex flex-wrap gap-1.5">
                           {(article.keywords ?? [])
                              .slice(0, MAX_TAGS)
                              .map((tag) => (
                                 <span
                                    key={tag}
                                    className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                                 >
                                    {`${TAG_PREFIX}${tag}`}
                                 </span>
                              ))}
                        </span>
                     ) : null}
                     <Button asChild className="mt-auto min-h-11 w-full">
                        <Link href={article.href}>
                           {t('readMore')}
                           <ArrowLeftIcon aria-hidden="true" />
                        </Link>
                     </Button>
                  </span>
               </article>
            ))}
         </div>
      </section>
   )
}
