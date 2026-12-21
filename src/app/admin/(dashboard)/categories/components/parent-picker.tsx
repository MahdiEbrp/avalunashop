'use client'

import { Label } from '@/components/admin/ui/label'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { buildCategoryPaths, collectSubtreeIds } from '@/lib/category-tree'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'

const CONTRACT_ROOT = '__root__' as const

export interface ParentOption {
   id: string
   title: string
   parentId: string | null
}
export function ParentPicker({
   categories,
   value,
   onChange,
   disabled,
   excludeId,
}: Readonly<{
   categories: ParentOption[]
   value: string | null
   onChange: (value: string | null) => void
   disabled: boolean
   excludeId?: string
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminCategories)
   const excluded = excludeId
      ? collectSubtreeIds(categories, excludeId)
      : new Set<string>()
   const paths = buildCategoryPaths(categories)
   return (
      <div className="space-y-1.5">
         <Label htmlFor="category-parent-picker">{t('parentLabel')}</Label>
         <Select
            value={value ?? CONTRACT_ROOT}
            disabled={disabled}
            onValueChange={(next) => {
               onChange(next === CONTRACT_ROOT ? null : next)
            }}
         >
            <SelectTrigger id="category-parent-picker">
               <SelectValue />
            </SelectTrigger>
            <SelectContent>
               <SelectItem value="__root__">{t('parentNone')}</SelectItem>
               {categories
                  .filter((category) => !excluded.has(category.id))
                  .map((category) => (
                     <SelectItem key={category.id} value={category.id}>
                        {paths.get(category.id)}
                     </SelectItem>
                  ))}
            </SelectContent>
         </Select>
      </div>
   )
}
