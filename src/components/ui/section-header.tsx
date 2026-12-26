import { cn } from '@/lib/utils'
import { ChevronLeftIcon } from 'lucide-react'
import Link from 'next/link'

/**
 * Landing section header: a brand-red accent bar, black-weight title with an
 * optional muted subtitle, and the «مشاهده همه» action as a pill at the far
 * edge. The pill text is `brand-foreground` (the AA step on soft/card in
 * both themes), never raw brand red on its own wash. Purely presentational.
 */
export function SectionHeader({
   title,
   subtitle,
   actionLabel,
   actionHref,
   icon,
   className,
}: Readonly<{
   title: string
   subtitle?: string
   /** When both are set, a link renders at the opposite edge. */
   actionLabel?: string
   actionHref?: string
   /** Optional leading icon inside a tinted circle. */
   icon?: React.ReactNode
   className?: string
}>) {
   return (
      <div
         className={cn(
            'mb-5 flex items-end justify-between gap-3 md:mb-6',
            className
         )}
      >
         <div className="flex min-w-0 items-start gap-3">
            {icon ? (
               <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-digikala-soft text-brand-foreground">
                  {icon}
               </span>
            ) : (
               <span
                  aria-hidden="true"
                  className="mt-1 h-8 w-1.5 shrink-0 rounded-full bg-digikala md:h-10"
               />
            )}
            <div className="min-w-0">
               <h2 className="text-lg font-black leading-7 text-foreground md:text-2xl md:leading-9">
                  {title}
               </h2>
               {subtitle ? (
                  <p className="mt-1 max-w-xl text-xs leading-6 text-muted-foreground md:text-sm">
                     {subtitle}
                  </p>
               ) : null}
            </div>
         </div>
         {actionLabel && actionHref ? (
            <Link
               href={actionHref}
               className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-brand-foreground shadow-card transition hover:border-digikala/40 hover:bg-digikala-soft md:px-4 md:text-sm"
            >
               {actionLabel}
               <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
         ) : null}
      </div>
   )
}
