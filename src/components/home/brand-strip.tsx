import { SectionHeader } from '@/components/ui/section-header'
import { cn } from '@/lib/utils'
import type { BrandItem } from '@/types/home'
import Image from 'next/image'
import Link from 'next/link'

const FEW_BRANDS_MAX = 6

/**
 * «برندهای محبوب» — brand logos when the admin uploaded them, a monogram
 * tile otherwise. Real catalog data only.
 */
export function BrandStrip({
   brands,
   title,
   subtitle,
   ariaLabel,
   className,
}: Readonly<{
   brands: BrandItem[]
   title: string
   subtitle?: string
   ariaLabel: string
   className?: string
}>) {
   if (brands.length === 0) return null

   return (
      <section aria-label={ariaLabel} className={className}>
         <SectionHeader title={title} subtitle={subtitle} />
         <div
            className={cn(
               'scrollbar-none -mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-2 sm:-mx-5 sm:px-5 md:mx-0 md:flex-wrap md:overflow-visible md:px-0',
               brands.length <= FEW_BRANDS_MAX &&
                  'justify-center md:justify-center'
            )}
         >
            {brands.map((brand) => (
               <Link
                  key={brand.id}
                  href={brand.href}
                  className="group flex h-28 w-32 shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-3xl border border-border bg-card p-3 text-center shadow-card transition motion-safe:hover:-translate-y-0.5 hover:border-digikala/40 hover:shadow-lift md:h-32 md:w-40"
               >
                  {brand.logo ? (
                     <span className="block h-14 w-24 rounded-2xl bg-white px-2 py-1.5 md:h-16 md:w-28">
                        <span className="relative block h-full w-full">
                           <Image
                              src={brand.logo}
                              alt=""
                              fill
                              sizes="112px"
                              className="object-contain"
                           />
                        </span>
                     </span>
                  ) : (
                     <span
                        aria-hidden="true"
                        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-digikala-soft text-xl font-black text-brand-foreground"
                     >
                        {brand.title.trim().slice(0, 1)}
                     </span>
                  )}
                  <span className="max-w-28 truncate text-xs font-bold text-foreground md:text-sm">
                     {brand.title}
                  </span>
               </Link>
            ))}
         </div>
      </section>
   )
}
