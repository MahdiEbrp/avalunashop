'use client'

import { FiltersCard } from '@/components/admin/filters-card'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { useSyncedState } from '@/hooks/use-synced-state'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { CheckIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'

const Q_CONST_Q_PARAMS_GET_Q = 'q' as const
const STATUS = 'status' as const
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const CATEGORY = 'category' as const
const PAGE = 'page' as const
const ADMIN_BANNERS = '/admin/banners' as const

const ALL = '__all__'

function Field({
   label,
   children,
   className,
}: Readonly<{ label: string; children: ReactNode; className?: string }>) {
   return (
      <label
         className={className ? `block min-w-0 ${className}` : 'block min-w-0'}
      >
         <span className="mb-1.5 block text-2xs leading-4 font-medium text-muted-foreground">
            {label}
         </span>
         {children}
      </label>
   )
}

export function BannerFilters({
   categories,
}: Readonly<{ categories: { id: string; title: string }[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBanners)
   const router = useRouter()
   const params = useSearchParams()
   const q = params.get(Q_CONST_Q_PARAMS_GET_Q) ?? ''
   const [query, setQuery] = useSyncedState(q)
   const rawStatus = params.get(STATUS)
   const status =
      rawStatus === ACTIVE || rawStatus === INACTIVE ? rawStatus : ALL
   const category = params.get(CATEGORY)?.trim() || ALL
   const activeCount =
      Number(Boolean(q.trim())) +
      Number(status !== ALL) +
      Number(category !== ALL)

   function push(changes: Record<string, string>) {
      const next = new URLSearchParams(params.toString())
      next.delete(PAGE)
      for (const [key, value] of Object.entries(changes)) {
         if (value) next.set(key, value)
         else next.delete(key)
      }
      const search = next.toString()
      const formatAdminBannersSearch = () => {
         const formatted = `/admin/banners?${search}` as const
         return formatted
      }
      router.push(search ? formatAdminBannersSearch() : ADMIN_BANNERS)
   }

   return (
      <form
         onSubmit={(event) => {
            event.preventDefault()
            push({ q: query.trim() })
         }}
      >
         <FiltersCard title={t('filtersTitle')} activeCount={activeCount}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
               <Field
                  label={t('filterSearch')}
                  className="col-span-2 sm:col-span-1"
               >
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     aria-label={t('filterSearch')}
                     autoComplete="off"
                     className="h-10 min-w-0"
                  />
               </Field>
               <Field label={t('filterStatus')}>
                  <Select
                     value={status}
                     onValueChange={(value) => {
                        push({ status: value === ALL ? '' : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={t('filterStatus')}
                     >
                        <SelectValue placeholder={t('filterAll')} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>{t('filterAll')}</SelectItem>
                        <SelectItem value="active">
                           {t('statusActive')}
                        </SelectItem>
                        <SelectItem value="inactive">
                           {t('statusInactive')}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </Field>
               <Field label={t('filterCategory')}>
                  <Select
                     value={category}
                     onValueChange={(value) => {
                        push({ category: value === ALL ? '' : value })
                     }}
                  >
                     <SelectTrigger
                        className="w-full"
                        aria-label={t('filterCategory')}
                     >
                        <SelectValue placeholder={t('filterAllCategories')} />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {t('filterAllCategories')}
                        </SelectItem>
                        {categories.map((item) => (
                           <SelectItem key={item.id} value={item.id}>
                              {item.title}
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </Field>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-3">
               <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                     setQuery('')
                     router.push(ADMIN_BANNERS)
                  }}
               >
                  <XIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {t('filterClear')}
               </Button>
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1 h-4 w-4" aria-hidden="true" />
                  {t('filterApply')}
               </Button>
            </div>
         </FiltersCard>
      </form>
   )
}
