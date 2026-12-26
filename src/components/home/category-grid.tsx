import { CategoryArtwork } from '@/components/home/category-artwork'
import { SectionHeader } from '@/components/ui/section-header'
import {
   COUNT_PLACEHOLDER,
   STOREFRONT_MESSAGE_NAMESPACE,
   STORE_LOCALE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import type { CategoryTile } from '@/types/home'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

const faCount = new Intl.NumberFormat(STORE_LOCALE)
const FEW_CATEGORIES_MAX = 6

/** Category discovery with real admin artwork and honest visible-product counts. */
export function CategoryGrid({
   categories,
   title,
   subtitle,
   actionLabel,
   actionHref,
   countLabel,
   className,
}: Readonly<{
   categories: CategoryTile[]
   title: string
   subtitle?: string
   actionLabel?: string
   actionHref?: string
   /** e.g. "{count} محصول" — `{count}` is replaced with a fa-IR number. */
   countLabel: string
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   if (categories.length === 0) return null

   /* A handful of categories centres as a capped group; the full grid
      only earns its six columns once there is enough to fill them. */
   const few = categories.length <= FEW_CATEGORIES_MAX

   return (
      <section aria-label={title} className={className}>
         <SectionHeader
            title={title}
            subtitle={subtitle}
            actionLabel={actionLabel}
            actionHref={actionHref}
         />
         <div
            className={cn(
               few
                  ? 'mx-auto flex max-w-4xl flex-wrap justify-center gap-3 sm:gap-4'
                  : 'grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6 lg:gap-4'
            )}
         >
            {categories.map((category) => (
               <Link
                  key={category.id}
                  href={category.href}
                  aria-label={t('categoryCountAria', {
                     title: category.title,
                     count: countLabel.replace(
                        COUNT_PLACEHOLDER,
                        faCount.format(category.productCount)
                     ),
                  })}
                  className={cn(
                     'group flex min-w-0 flex-col items-center gap-2.5 rounded-3xl border border-border bg-secondary/60 p-3 text-center transition motion-safe:hover:-translate-y-0.5 hover:border-digikala/40 hover:bg-card hover:shadow-lift md:p-4',
                     few && 'w-36 sm:w-44 lg:w-48'
                  )}
               >
                  <span
                     aria-hidden="true"
                     className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-card text-xl font-black text-primary shadow-card ring-1 ring-border transition group-hover:ring-digikala/40 md:h-24 md:w-24"
                  >
                     <CategoryArtwork
                        image={category.image}
                        iconName={category.iconName}
                        label={category.title}
                        sizes="(min-width: 768px) 96px, 64px"
                     />
                  </span>
                  <span className="line-clamp-2 min-h-10 text-xs font-bold leading-5 text-foreground md:text-sm">
                     {category.title}
                  </span>
                  <span className="rounded-full bg-digikala-soft px-2.5 py-0.5 text-2xs font-bold tabular-nums text-brand-foreground">
                     {countLabel.replace(
                        COUNT_PLACEHOLDER,
                        faCount.format(category.productCount)
                     )}
                  </span>
               </Link>
            ))}
         </div>
      </section>
   )
}
