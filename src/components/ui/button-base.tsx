import { cn } from '@/lib/utils'
import * as React from 'react'

/** Design-system escape hatch for existing bespoke actions (tabs, galleries,
 * slider controls). Preserves their layout while unifying focus and disabled
 * treatment. Prefer the full Button primitive for new actions.
 */
export const ButtonBase = React.forwardRef<
   HTMLButtonElement,
   React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, ...props }, ref) => (
   <button
      ref={ref}
      className={cn(
         'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
         className
      )}
      {...props}
   />
))
ButtonBase.displayName = 'ButtonBase'
