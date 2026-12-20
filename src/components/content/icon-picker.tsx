'use client'
import { SelectField } from '@/components/ui/select-field'
import { CONTENT_ICONS, type ContentIconName } from '@/lib/content-schema'

import { ContentIcon } from './content-icon'

const labels: Record<ContentIconName, string> = {
   none: 'بدون آیکن',
   home: 'خانه',
   grid: 'دسته‌بندی',
   bag: 'سبد',
   user: 'حساب',
   phone: 'تلفن',
   mail: 'ایمیل',
   info: 'اطلاعات',
   help: 'راهنما',
   truck: 'ارسال',
   gift: 'هدیه',
   sparkles: 'پیشنهاد',
   watch: 'ساعت',
   shirt: 'پوشاک',
   headphones: 'هدفون',
   laptop: 'رایانه',
   cable: 'کابل',
   zap: 'برق',
   instagram: 'شبکه اجتماعی',
   link: 'پیوند',
}
export function IconPicker({
   value,
   onChange,
   label = 'آیکن',
}: Readonly<{
   value: ContentIconName
   onChange: (value: ContentIconName) => void
   label?: string
}>) {
   return (
      <label className="inline-flex items-center gap-2">
         <span className="sr-only">{label}</span>
         <ContentIcon name={value} />
         <SelectField
            aria-label={label}
            className="rounded border bg-background p-2"
            value={value}
            onChange={(e) => {
               onChange(e.target.value as ContentIconName)
            }}
         >
            {CONTENT_ICONS.map((icon) => (
               <option key={icon} value={icon}>
                  {labels[icon]}
               </option>
            ))}
         </SelectField>
      </label>
   )
}
