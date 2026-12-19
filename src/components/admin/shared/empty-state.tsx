import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export type AdminEmptyStateVariant =
   'no-data' | 'no-results' | 'error' | 'restricted'
export type AdminEmptyStateSize = 'sm' | 'md'

const sizeClasses: Record<AdminEmptyStateSize, string> = {
   sm: 'gap-2 px-4 py-8',
   md: 'gap-3 px-6 py-12 sm:py-14',
}
const iconClasses: Record<AdminEmptyStateSize, string> = {
   sm: 'size-10 [&_svg]:size-5',
   md: 'size-14 [&_svg]:size-7',
}

/** Consistent accessible empty, filtered, error, and restricted states for admin pages. */
export function AdminEmptyState({
   action,
   description,
   icon: Icon,
   size = 'md',
   title,
   variant = 'no-data',
}: Readonly<{
   action?: ReactNode
   description?: string
   icon: LucideIcon
   size?: AdminEmptyStateSize
   title: string
   variant?: AdminEmptyStateVariant
}>) {
   return (
      <section
         className={`flex flex-col items-center rounded-xl border border-dashed border-border bg-card text-center ${sizeClasses[size]}`}
         role={variant === 'error' ? 'alert' : 'status'}
         aria-live={variant === 'error' ? 'assertive' : 'polite'}
      >
         <span
            aria-hidden="true"
            className={`grid shrink-0 place-items-center rounded-2xl bg-secondary text-muted-foreground ${iconClasses[size]}`}
         >
            <Icon />
         </span>
         <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">{title}</p>
            {description ? (
               <p className="max-w-md text-sm leading-6 text-muted-foreground">
                  {description}
               </p>
            ) : null}
         </div>
         {action ? <div className="mt-1">{action}</div> : null}
      </section>
   )
}
