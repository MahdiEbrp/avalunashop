'use client'

import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { CONTENT_ICONS, type ContentIconName } from '@/lib/content-schema'
import { useTranslations } from 'next-intl'

import { ContentIcon } from './content-icon'

const ICON_NAMESPACE = 'contentIcon'

export function IconPicker({
   value,
   onChange,
   label,
}: Readonly<{
   value: ContentIconName
   onChange: (value: ContentIconName) => void
   label?: string
}>) {
   const t = useTranslations(ICON_NAMESPACE)
   const accessibleLabel = label ?? t('label')
   return (
      <label className="inline-flex items-center gap-2">
         <span className="sr-only">{accessibleLabel}</span>
         <ContentIcon name={value} />
         <Select
            value={value}
            onValueChange={(next) => {
               onChange(next as ContentIconName)
            }}
         >
            <SelectTrigger
               aria-label={accessibleLabel}
               className="min-h-11 w-auto border-transparent bg-muted/60 shadow-none focus:ring-0"
            >
               <SelectValue />
            </SelectTrigger>
            <SelectContent>
               {CONTENT_ICONS.map((icon) => (
                  <SelectItem key={icon} value={icon}>
                     {t(icon)}
                  </SelectItem>
               ))}
            </SelectContent>
         </Select>
      </label>
   )
}
