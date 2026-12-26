'use client'

import { Input } from '@/components/admin/ui/input'
import { formatNumberInput, parseNumberInput } from '@/lib/attribute-inputs'
import { cn } from '@/lib/utils'
import * as React from 'react'

/* Digits in any of the three layouts the admin might type on. The caret is
   tracked in digits, not characters, because formatting inserts thousand
   separators the typist never pressed. */
const DIGITS_PATTERN = /[0-9۰-۹٠-٩]/g
const DIGIT_PATTERN = /[0-9۰-۹٠-٩]/

function digitsBefore(text: string, caret: number): number {
   return text.slice(0, caret).match(DIGITS_PATTERN)?.length ?? 0
}

function caretAfterDigits(text: string, digits: number): number {
   if (digits <= 0) return 0
   let seen = 0
   /* The formatted text is digits and separators only, so code-point
      indexes are caret indexes. */
   // eslint-disable-next-line @typescript-eslint/no-misused-spread -- digits/separators only, see above
   for (const [index, character] of [...text].entries()) {
      if (DIGIT_PATTERN.test(character)) {
         seen += 1
         if (seen === digits) return index + 1
      }
   }
   return text.length
}

export interface PersianNumberInputProps extends Omit<
   React.InputHTMLAttributes<HTMLInputElement>,
   'value' | 'onChange' | 'type'
> {
   /** The numeric form value; `null`/`undefined` renders empty. */
   value?: number | null
   /** Receives the parsed number, or `undefined` when the box is empty. */
   onValueChange: (value: number | undefined) => void
   /**
    * Show «۰» for a real zero instead of the placeholder. Money boxes keep
    * zero empty (the placeholder already says it); a preparation time of
    * zero days is a fact worth printing.
    */
   showZero?: boolean
}

/**
 * A number box that speaks Persian while typing: «250000» becomes
 * «۲۵۰٬۰۰۰» on the keystroke, and the form still receives `250000`.
 *
 * Text with `inputMode="decimal"`, not `type="number"` — a number box drops
 * Persian digits outright and cannot hold a separator at all. Reformatting
 * on every keystroke would normally throw the caret to the end mid-edit, so
 * the caret is restored to just after the same digit it followed before the
 * format ran.
 */
export const PersianNumberInput = React.forwardRef<
   HTMLInputElement,
   PersianNumberInputProps
>(({ value, onValueChange, showZero = false, className, ...props }, ref) => {
   const inputRef = React.useRef<HTMLInputElement | null>(null)
   const pendingCaretDigits = React.useRef<number | null>(null)

   const shown =
      value === null || value === undefined || (value === 0 && !showZero)
         ? ''
         : formatNumberInput(value)

   React.useLayoutEffect(() => {
      const input = inputRef.current
      const digits = pendingCaretDigits.current
      if (!input || digits === null) return
      pendingCaretDigits.current = null
      if (document.activeElement !== input) return
      const caret = caretAfterDigits(input.value, digits)
      input.setSelectionRange(caret, caret)
   }, [shown])

   return (
      <Input
         {...props}
         ref={(node) => {
            inputRef.current = node
            if (typeof ref === 'function') ref(node)
            else if (ref) ref.current = node
         }}
         inputMode="decimal"
         dir="ltr"
         value={shown}
         className={cn(
            'border-transparent bg-muted shadow-none tabular-nums focus-visible:bg-accent focus-visible:ring-0 focus-visible:ring-offset-0',
            className
         )}
         onChange={(event) => {
            pendingCaretDigits.current = digitsBefore(
               event.target.value,
               event.target.selectionStart ?? event.target.value.length
            )
            onValueChange(parseNumberInput(event.target.value))
         }}
      />
   )
})
PersianNumberInput.displayName = 'PersianNumberInput'
