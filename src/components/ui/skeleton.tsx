import { cn } from '@/lib/utils'

/**
 * Loading placeholder. A single pulsing block — compose with grid/flex for
 * card-shaped skeletons. `aria-hidden` because the surrounding region should
 * carry `aria-busy` instead.
 */
const DEFAULT_SKELETON_VARIANT = 'default'

export function Skeleton({
   className,
   variant = DEFAULT_SKELETON_VARIANT,
   ...props
}: Readonly<
   React.HTMLAttributes<HTMLDivElement> & {
      /** `square` fills edge-to-edge media slots (rounded card corners stay);
       * `pill` matches chip-shaped placeholders. */
      variant?: 'default' | 'square' | 'pill'
   }
>) {
   return (
      <div
         aria-hidden="true"
         className={cn(
            'animate-pulse rounded-lg bg-muted',
            variant === 'square' && 'rounded-none',
            variant === 'pill' && 'rounded-full',
            className
         )}
         {...props}
      />
   )
}

/** A product-card-shaped skeleton for listing grids. */
export function ProductCardSkeleton() {
   return (
      <div
         aria-hidden="true"
         className="overflow-hidden rounded-2xl border border-border bg-card shadow-card"
      >
         <Skeleton variant="square" className="aspect-4/3 w-full" />
         <div className="space-y-2 p-2.5 sm:p-3">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-9 w-full" />
         </div>
      </div>
   )
}
