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
   subtitle,
   seeAllLabel,
   seeAllHref,
   ariaLabel,
   className,
}: Readonly<{
   articles: MagArticle[]
   title: string
   subtitle?: string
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
            subtitle={subtitle}
            actionLabel={seeAllLabel}
            actionHref={seeAllHref}
         />
         <div className="grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-4">
            {articles.map((article, index) => (
               <article
                  key={article.slug}
                  className={cn(
                     'group flex flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-card transition motion-safe:hover:-translate-y-0.5 hover:shadow-lift',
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
                           className="object-cover transition-transform duration-700 motion-safe:group-hover:scale-105"
                        />
                     ) : null}
                     {article.category ? (
                        <span className="absolute start-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-brand-ink shadow-sm backdrop-blur">
                           {article.category}
                        </span>
                     ) : null}
                  </Link>
                  <span className="flex flex-1 flex-col gap-2 p-4 md:p-5">
                     <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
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
                           'line-clamp-2 text-foreground',
                           index === 0
                              ? 'text-base font-black leading-7 md:text-xl md:leading-9'
                              : 'text-sm font-bold leading-6 md:text-base md:leading-7'
                        )}
                     >
                        {article.title}
                     </span>
                     {article.description ? (
                        <span
                           className={cn(
                              'text-xs leading-6 text-muted-foreground',
                              index === 0 ? 'line-clamp-3' : 'line-clamp-2'
                           )}
                        >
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
                     <Button
                        asChild
                        variant="secondary"
                        className="mt-auto min-h-11 w-full justify-between px-4"
                     >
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
