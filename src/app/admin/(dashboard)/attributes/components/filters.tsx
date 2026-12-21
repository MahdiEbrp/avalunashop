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
import { ATTRIBUTE_SORTS, NO_GROUP } from '@/lib/admin/attributes'
import { ATTRIBUTE_TYPES } from '@/lib/attributes'
import messages from '@/message/fa.json'
import { CheckIcon, XIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { type ReactNode, useState } from 'react'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_ATTRIBUTES = 'adminAttributes' as const
const Q_CONST_QUERY_SET_QUERY = 'q' as const
const STATUS = 'status' as const
const ALL_CONST_STATUS_SEARCH_PAR = 'all' as const
const SORT = 'sort' as const
const ORDER = 'order' as const
const TYPE = 'type' as const
const GROUP = 'group' as const
const PAGE = 'page' as const
const ADMIN_ATTRIBUTES_2 = '/admin/attributes' as const

const t = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_ATTRIBUTES,
})

const ALL = '__all__'

const SORT_LABELS = {
   order: t('sortOrder'),
   name: t('sortName'),
   usage: t('sortUsage'),
} as const

/** Label-over-control field — the label is part of the hit target. */
function Field({
   label,
   children,
}: Readonly<{ label: string; children: ReactNode }>) {
   return (
      <label className="block">
         <span className="mb-1.5 block text-2xs leading-4 font-medium text-muted-foreground">
            {label}
         </span>
         {children}
      </label>
   )
}

interface AttributeFiltersProps {
   groups: { id: string; name: string }[]
}

/**
 * URL-driven filter bar for the attributes list. Every choice lives in the
 * query string so the server component filters and paginates directly; the
 * text applies on submit, the selects push immediately.
 */
export function AttributeFilters({ groups }: Readonly<AttributeFiltersProps>) {
   const router = useRouter()
   const searchParams = useSearchParams()
   const [query, setQuery] = useState(
      searchParams.get(Q_CONST_QUERY_SET_QUERY) ?? ''
   )

   const status = searchParams.get(STATUS) ?? ALL_CONST_STATUS_SEARCH_PAR
   const sort = searchParams.get(SORT) ?? ORDER
   const type = searchParams.get(TYPE) ?? ALL
   const group = searchParams.get(GROUP) ?? ALL

   const activeCount = [
      searchParams.get(Q_CONST_QUERY_SET_QUERY),
      searchParams.get(TYPE),
      searchParams.get(GROUP),
      status === ALL_CONST_STATUS_SEARCH_PAR ? null : status,
      sort === ORDER ? null : sort,
   ].filter(Boolean).length

   const replace = (key: string, value: string | null) => {
      const next = new URLSearchParams(searchParams.toString())

      if (value === null || [ALL, ''].includes(value)) {
         next.delete(key)
      } else {
         next.set(key, value)
      }
      /* Any filter change starts a new result set; keeping the old page
         number would land on an empty page. */
      next.delete(PAGE)
      const formatAdminAttributesNextToString = () => {
         const formatted = `/admin/attributes?${next.toString()}` as const
         return formatted
      }
      router.push(formatAdminAttributesNextToString())
   }

   const onSubmit = (event: React.SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault()
      replace(Q_CONST_QUERY_SET_QUERY, query)
   }

   const clearAll = () => {
      setQuery('')
      router.push(ADMIN_ATTRIBUTES_2)
   }

   return (
      <FiltersCard title={t('filtersTitle')} activeCount={activeCount}>
         <form
            onSubmit={onSubmit}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
         >
            <Field label={t('filterSearchLabel')}>
               <Input
                  value={query}
                  onChange={(event) => {
                     setQuery(event.target.value)
                  }}
                  placeholder={t('filterSearchPlaceholder')}
                  maxLength={100}
               />
            </Field>

            <Field label={t('filterType')}>
               <Select
                  value={type}
                  onValueChange={(value) => {
                     replace(TYPE, value)
                  }}
               >
                  <SelectTrigger>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value={ALL}>{t('filterTypeAll')}</SelectItem>
                     {ATTRIBUTE_TYPES.map((attributeType) => {
                        const formatTypeAttributeType = () => {
                           const formatted = `type${attributeType}` as const
                           return formatted
                        }
                        return (
                           <SelectItem
                              key={attributeType}
                              value={attributeType}
                           >
                              {t(formatTypeAttributeType())}
                           </SelectItem>
                        )
                     })}
                  </SelectContent>
               </Select>
            </Field>

            <Field label={t('filterGroup')}>
               <Select
                  value={group}
                  onValueChange={(value) => {
                     replace(GROUP, value)
                  }}
               >
                  <SelectTrigger>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value={ALL}>{t('filterGroupAll')}</SelectItem>
                     <SelectItem value={NO_GROUP}>
                        {t('filterGroupNone')}
                     </SelectItem>
                     {groups.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                           {item.name}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            </Field>

            <Field label={t('filterStatus')}>
               <Select
                  value={status}
                  onValueChange={(value) => {
                     replace(STATUS, value)
                  }}
               >
                  <SelectTrigger>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="all">{t('statusAll')}</SelectItem>
                     <SelectItem value="active">{t('statusActive')}</SelectItem>
                     <SelectItem value="archived">
                        {t('statusArchived')}
                     </SelectItem>
                     <SelectItem value="required">
                        {t('statusRequired')}
                     </SelectItem>
                  </SelectContent>
               </Select>
            </Field>

            <Field label={t('filterSort')}>
               <Select
                  value={sort}
                  onValueChange={(value) => {
                     replace(SORT, value)
                  }}
               >
                  <SelectTrigger>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     {ATTRIBUTE_SORTS.map((option) => (
                        <SelectItem key={option} value={option}>
                           {SORT_LABELS[option]}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            </Field>

            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                  {t('filterApply')}
               </Button>
               {activeCount > 0 ? (
                  <Button
                     type="button"
                     size="sm"
                     variant="ghost"
                     onClick={clearAll}
                  >
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {t('filterClear')}
                  </Button>
               ) : null}
            </div>
         </form>
      </FiltersCard>
   )
}
