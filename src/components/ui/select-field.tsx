import { cn } from '@/lib/utils'
import * as React from 'react'

/** Accessible, styled select boundary for forms that need native form values
 * and onChange semantics. Interactive menus should use the Radix Select UI.
 */
export const SelectField = React.forwardRef<
   HTMLSelectElement,
   React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
   <select
      ref={ref}
      className={cn(
         'min-h-10 rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
         className
      )}
      {...props}
   />
))
SelectField.displayName = 'SelectField'
