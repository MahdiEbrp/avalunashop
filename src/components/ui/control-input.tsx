import { cn } from '@/lib/utils'
import * as React from 'react'

import { Input } from './input'

/** Shared input boundary: text-like fields use the styled Input primitive;
 * checkbox/radio, colour and file inputs retain their browser semantics and
 * caller-supplied dimensions rather than inheriting a full-width text field.
 */
const SPECIAL_INPUT_TYPES = new Set([
   'checkbox',
   'radio',
   'color',
   'file',
   'hidden',
])

export const ControlInput = React.forwardRef<
   HTMLInputElement,
   React.InputHTMLAttributes<HTMLInputElement>
>(({ type, className, ...props }, ref) => {
   if (type && SPECIAL_INPUT_TYPES.has(type)) {
      return (
         <input
            ref={ref}
            type={type}
            className={cn(
               type !== 'hidden' &&
                  'accent-primary focus-visible:ring-2 focus-visible:ring-ring',
               className
            )}
            {...props}
         />
      )
   }
   return <Input ref={ref} type={type} className={className} {...props} />
})
ControlInput.displayName = 'ControlInput'
