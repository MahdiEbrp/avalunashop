'use client'
import { ControlInput } from '@/components/ui/control-input'
import { isSafeContentLink } from '@/lib/content-schema'
import { useId } from 'react'

const suggestions = [
   ['خانه', '/'],
   ['محصولات', '/products'],
   ['درباره ما', '/about'],
   ['تماس با ما', '/contact'],
   ['پرسش‌های متداول', '/faq'],
   ['سبد خرید', '/cart'],
   ['حساب کاربری', '/profile'],
   ['پیگیری سفارش', '/profile/orders'],
   ['شرایط استفاده', '/terms'],
   ['حریم خصوصی', '/privacy'],
   ['ارسال', '/shipping'],
   ['بازگشت', '/returns'],
] as const
export function LinkPicker({
   value,
   onChange,
   label = 'پیوند امن',
   disabled = false,
}: Readonly<{
   value: string
   onChange: (value: string) => void
   label?: string
   disabled?: boolean
}>) {
   const safe = isSafeContentLink(value)
   const listId = `store-content-routes-${useId().replaceAll(':', '')}`
   return (
      <label className="block">
         <span>{label}</span>
         <ControlInput
            aria-label={label}
            disabled={disabled}
            list={listId}
            dir="ltr"
            autoComplete="off"
            className="mt-1 w-full rounded-lg border bg-background p-2"
            value={value}
            onChange={(e) => {
               onChange(e.target.value)
            }}
            aria-invalid={value.length > 0 && !safe}
         />
         <datalist id={listId}>
            {suggestions.map(([title, href]) => (
               <option key={href} value={href}>
                  {title}
               </option>
            ))}
         </datalist>
         {value.length > 0 && !safe ? (
            <span className="text-xs text-destructive">
               فقط مسیر داخلی با یک / یا نشانی HTTPS معتبر پذیرفته می‌شود.
            </span>
         ) : (
            <span className="text-xs text-muted-foreground">
               مسیر داخلی یا HTTPS امن وارد کنید.
            </span>
         )}
      </label>
   )
}
