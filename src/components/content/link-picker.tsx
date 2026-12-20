'use client'
import { ControlInput } from '@/components/ui/control-input'
import { isSafeContentLink } from '@/lib/content-schema'
import { useTranslations } from 'next-intl'
import { useId } from 'react'

const LINK_PICKER_NAMESPACE = 'linkPicker'
const CONTENT_ROUTES_ID_PREFIX = 'store-content-routes-'
const REACT_ID_SEPARATOR = ':'

const suggestions = [
   ['home', '/'],
   ['products', '/products'],
   ['about', '/about'],
   ['contact', '/contact'],
   ['faq', '/faq'],
   ['cart', '/cart'],
   ['profile', '/profile'],
   ['orders', '/profile/orders'],
   ['terms', '/terms'],
   ['privacy', '/privacy'],
   ['shipping', '/shipping'],
   ['returns', '/returns'],
] as const
export function LinkPicker({
   value,
   onChange,
   label,
   disabled = false,
}: Readonly<{
   value: string
   onChange: (value: string) => void
   label?: string
   disabled?: boolean
}>) {
   const t = useTranslations(LINK_PICKER_NAMESPACE)
   const accessibleLabel = label ?? t('label')
   const safe = isSafeContentLink(value)
   const listId = `${CONTENT_ROUTES_ID_PREFIX}${useId().replaceAll(REACT_ID_SEPARATOR, '')}`
   return (
      <label className="block">
         <span>{accessibleLabel}</span>
         <ControlInput
            aria-label={accessibleLabel}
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
                  {t(title)}
               </option>
            ))}
         </datalist>
         {value.length > 0 && !safe ? (
            <span className="text-xs text-destructive">{t('invalid')}</span>
         ) : (
            <span className="text-xs text-muted-foreground">{t('hint')}</span>
         )}
      </label>
   )
}
