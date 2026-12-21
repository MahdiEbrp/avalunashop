import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

const MD_SIZE_MD = 'md' as const
const NO_DATA = 'no-data' as const
const ERROR = 'error' as const
const ALERT = 'alert' as const
const STATUS = 'status' as const
const ASSERTIVE = 'assertive' as const
const POLITE = 'polite' as const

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
   size = MD_SIZE_MD,
   title,
   variant = NO_DATA,
}: Readonly<{
   action?: ReactNode
   description?: string
   icon: LucideIcon
   size?: AdminEmptyStateSize
   title: string
   variant?: AdminEmptyStateVariant
}>) {
   const formatFlexFlexColItemsCenterRoundedXlBorderBor = () => {
      const formatted =
         `flex flex-col items-center rounded-xl border border-dashed border-border bg-card text-center ${sizeClasses[size]}` as const
      return formatted
   }
   const formatGridShrink_0PlaceItemsCenterRounded_2xlBg_ = () => {
      const formatted =
         `grid shrink-0 place-items-center rounded-2xl bg-secondary text-muted-foreground ${iconClasses[size]}` as const
      return formatted
   }
   return (
      <section
         className={formatFlexFlexColItemsCenterRoundedXlBorderBor()}
         role={variant === ERROR ? ALERT : STATUS}
         aria-live={variant === ERROR ? ASSERTIVE : POLITE}
      >
         <span
            aria-hidden="true"
            className={formatGridShrink_0PlaceItemsCenterRounded_2xlBg_()}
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
