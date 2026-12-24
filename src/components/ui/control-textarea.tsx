import { cn } from '@/lib/utils'
import * as React from 'react'

/** Text area boundary for existing editor layouts; preserves their explicit
 * sizes while providing the same focus and disabled affordances as other fields.
 */
export const ControlTextarea = React.forwardRef<
   HTMLTextAreaElement,
   React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
   <textarea
      ref={ref}
      className={cn(
         'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
         className
      )}
      {...props}
   />
))
ControlTextarea.displayName = 'ControlTextarea'
