'use client'

import { SelectField } from '@/components/ui/select-field'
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
         <SelectField
            aria-label={accessibleLabel}
            className="rounded border bg-background p-2"
            value={value}
            onChange={(e) => {
               onChange(e.target.value as ContentIconName)
            }}
         >
            {CONTENT_ICONS.map((icon) => (
               <option key={icon} value={icon}>
                  {t(icon)}
               </option>
            ))}
         </SelectField>
      </label>
   )
}
