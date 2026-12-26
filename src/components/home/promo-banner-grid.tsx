import { cn } from '@/lib/utils'
import type { PromoBanner } from '@/types/home'
import Link from 'next/link'

import { BannerImage } from './banner-image'

/**
 * The promo tiles row — 1 column on phones, 2 on ≥sm, 4 on ≥lg. Fed by the
 * admin-managed `Banner` table; renders nothing without banners.
 */
export function PromoBannerGrid({
   banners,
   ariaLabel,
   className,
}: Readonly<{
   banners: PromoBanner[]
   ariaLabel: string
   className?: string
}>) {
   if (banners.length === 0) return null

   return (
      <section
         aria-label={ariaLabel}
         className={cn(
            'grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-4',
            className
         )}
      >
         {banners.map((banner) => (
            <Link
               key={banner.id}
               href={banner.href}
               aria-label={banner.label}
               className={cn(
                  'group relative aspect-wide overflow-hidden rounded-3xl bg-secondary shadow-card ring-1 ring-border transition hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  banners.length === 1 &&
                     'sm:col-span-2 sm:aspect-ultrawide lg:col-span-4'
               )}
            >
               <BannerImage
                  image={banner.image}
                  mobileImage={banner.mobileImage}
                  label={banner.label}
                  altText={banner.altText}
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                  className="object-cover transition-transform duration-700 motion-safe:group-hover:scale-105"
               />
               <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent"
               />
               <span className="absolute inset-x-4 bottom-4 flex flex-col items-start gap-1.5 text-white drop-shadow">
                  <span className="text-sm font-black leading-6 md:text-base">
                     {banner.label}
                  </span>
                  {banner.subtitle ? (
                     <span className="line-clamp-2 max-w-md text-xs leading-6 text-white">
                        {banner.subtitle}
                     </span>
                  ) : null}
                  {banner.ctaLabel ? (
                     <span className="mt-0.5 inline-flex min-h-9 items-center rounded-full bg-digikala px-4 text-xs font-black text-digikala-foreground shadow-lift transition group-hover:bg-crimson">
                        {banner.ctaLabel}
                     </span>
                  ) : null}
               </span>
            </Link>
         ))}
      </section>
   )
}
