import { ProductCardSkeleton, Skeleton } from '@/components/ui/skeleton'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

/**
 * Listing-shaped loading state: the header panel, toolbar, filter column
 * and card grid keep their places while the catalogue query runs, so the
 * page does not jump when the products land.
 */
export default async function ProductsLoading() {
   const t = await getTranslations(MESSAGE_NAMESPACE.products)
   return (
      <div
         dir="rtl"
         className="pb-4"
         role="status"
         aria-label={t('loadingLabel')}
      >
         <div className="mt-4 rounded-3xl border border-border bg-card px-5 py-6 shadow-card sm:px-8 sm:py-8">
            <Skeleton variant="pill" className="h-6 w-32" />
            <Skeleton className="mt-4 h-9 w-56 max-w-full" />
            <Skeleton className="mt-3 h-4 w-full max-w-xl" />
            <Skeleton variant="pill" className="mt-4 h-6 w-28" />
         </div>
         <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-border bg-card p-2 shadow-card md:flex-row">
            <Skeleton className="h-11 min-w-0 flex-1" />
            <Skeleton className="h-11 w-full shrink-0 md:w-60" />
         </div>
         <div className="mt-5 lg:grid lg:grid-cols-(--grid-listing) lg:items-start lg:gap-6">
            <div className="mb-5 hidden rounded-3xl border border-border bg-card p-5 shadow-card lg:block">
               <Skeleton className="h-5 w-32" />
               <div className="mt-4 space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-3/4" />
                  <Skeleton className="h-10 w-2/3" />
               </div>
               <Skeleton className="mt-6 h-5 w-24" />
               <div className="mt-4 flex flex-wrap gap-1.5">
                  <Skeleton variant="pill" className="h-9 w-20" />
                  <Skeleton variant="pill" className="h-9 w-24" />
                  <Skeleton variant="pill" className="h-9 w-16" />
               </div>
            </div>
            <Skeleton className="mb-5 h-12 w-full lg:hidden" />
            <div
               aria-hidden="true"
               className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4"
            >
               {Array.from({ length: 8 }, (_, index) => (
                  <ProductCardSkeleton key={index} />
               ))}
            </div>
         </div>
      </div>
   )
}
