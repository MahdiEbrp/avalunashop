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
import { ArrowLeftIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

const jalaliDate = new Intl.DateTimeFormat(STORE_LOCALE, {
   year: DATE_PART_NUMERIC,
   month: DATE_MONTH_LONG,
   day: DATE_PART_NUMERIC,
})

/** «آی‌والا مگ»-style magazine rail — fed by the published `Blog` table. */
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
               <Link
                  key={article.slug}
                  href={article.href}
                  className={cn(
                     'group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition motion-safe:hover:-translate-y-0.5 hover:shadow-md',
                     index === 0 && 'sm:col-span-2 sm:row-span-2 lg:col-span-2'
                  )}
               >
                  <span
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
                  </span>
                  <span className="flex flex-1 flex-col gap-1.5 p-3">
                     <time
                        dateTime={article.publishedAt}
                        className="text-xs tabular-nums text-muted-foreground"
                     >
                        {jalaliDate.format(new Date(article.publishedAt))}
                     </time>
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
                     {index === 0 ? (
                        <span className="line-clamp-2 text-2xs leading-5 text-muted-foreground">
                           {article.description}
                        </span>
                     ) : null}
                     <span className="mt-auto inline-flex items-center gap-1 pt-1 text-xs font-semibold text-digikala">
                        {t('readMore')}
                        <ArrowLeftIcon className="h-3 w-3" aria-hidden="true" />
                     </span>
                  </span>
               </Link>
            ))}
         </div>
      </section>
   )
}
