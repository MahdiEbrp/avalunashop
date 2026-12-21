import { CategoryArtwork } from '@/components/home/category-artwork'
import { SectionHeader } from '@/components/ui/section-header'
import {
   COUNT_PLACEHOLDER,
   STOREFRONT_MESSAGE_NAMESPACE,
   STORE_LOCALE,
} from '@/lib/storefront-constants'
import type { CategoryTile } from '@/types/home'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

const faCount = new Intl.NumberFormat(STORE_LOCALE)

/** Category discovery with real admin artwork and honest visible-product counts. */
export function CategoryGrid({
   categories,
   title,
   actionLabel,
   actionHref,
   countLabel,
   className,
}: Readonly<{
   categories: CategoryTile[]
   title: string
   actionLabel?: string
   actionHref?: string
   /** e.g. "{count} محصول" — `{count}` is replaced with a fa-IR number. */
   countLabel: string
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   if (categories.length === 0) return null

   return (
      <section aria-label={title} className={className}>
         <SectionHeader
            title={title}
            actionLabel={actionLabel}
            actionHref={actionHref}
         />
         <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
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
                  className="group flex flex-col items-center gap-2 rounded-2xl border border-border bg-card min-w-0 p-2 text-center transition sm:p-3 motion-safe:hover:-translate-y-0.5 hover:border-digikala/40 hover:shadow-md"
               >
                  <span
                     aria-hidden="true"
                     className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-secondary text-xl font-black text-primary md:h-20 md:w-20"
                  >
                     <CategoryArtwork
                        image={category.image}
                        iconName={category.iconName}
                        label={category.title}
                        sizes="(min-width: 768px) 80px, 64px"
                     />
                  </span>
                  <span className="line-clamp-2 min-h-8 text-2xs font-semibold leading-4 text-foreground md:text-xs">
                     {category.title}
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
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
