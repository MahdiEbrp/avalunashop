import { cn } from '@/lib/utils'
import { type VariantProps, cva } from 'class-variance-authority'
import * as React from 'react'

const textareaVariants = cva(
   'flex min-h-15 w-full rounded-md px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
   {
      variants: {
         variant: {
            default:
               'border border-input bg-card shadow-sm focus-visible:ring-1 focus-visible:ring-ring',
            /* Admin forms: a distinct token background carries the field,
               with no border and no focus ring — the same treatment the
               admin Select trigger uses. */
            muted: 'border border-transparent bg-muted shadow-none focus-visible:bg-accent focus-visible:ring-0 focus-visible:ring-offset-0',
         },
      },
      defaultVariants: {
         variant: 'default',
      },
   }
)

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> &
   VariantProps<typeof textareaVariants>

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
   ({ className, variant, ...props }, ref) => {
      return (
         <textarea
            className={cn(textareaVariants({ variant }), className)}
            ref={ref}
            {...props}
         />
      )
   }
)
Textarea.displayName = 'Textarea'

export { Textarea }
