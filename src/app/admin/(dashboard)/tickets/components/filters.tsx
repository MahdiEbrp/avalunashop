'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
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
import { CheckIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import type { ReactNode } from 'react'

const ALL = '__all__'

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

const STATUSES = ['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'] as const
const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const

export function TicketFilters() {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTickets)
   const router = useRouter()
   const params = useSearchParams()
   const q = params.get('q') ?? ''
   const [query, setQuery] = useSyncedState(q)
   const status = params.get('status') ?? ALL
   const priority = params.get('priority') ?? ALL

   const activeCount =
      Number(Boolean(q.trim())) +
      Number(status !== ALL) +
      Number(priority !== ALL)

   function push(changes: Record<string, string>) {
      const next = new URLSearchParams(params.toString())
      next.delete('page')
      for (const [key, value] of Object.entries(changes)) {
         if (value) next.set(key, value)
         else next.delete(key)
      }
      const search = next.toString()
      router.push(search ? `/admin/tickets?${search}` : '/admin/tickets')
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
               <Field label={t('filterSearch')}>
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     aria-label={t('filterSearch')}
                     placeholder={t('filterSearchPlaceholder')}
                     autoComplete="off"
                     className="h-10"
                  />
               </Field>

               <Field label={t('filterStatus')}>
                  <Select
                     value={status}
                     onValueChange={(value) => {
                        push({ status: value === ALL ? '' : value })
                     }}
                  >
                     <SelectTrigger className="h-10" aria-label={t('filterStatus')}>
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>{t('anyStatus')}</SelectItem>
                        {STATUSES.map((option) => (
                           <SelectItem key={option} value={option}>
                              {t(`status${option}`)}
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </Field>

               <Field label={t('filterPriority')}>
                  <Select
                     value={priority}
                     onValueChange={(value) => {
                        push({ priority: value === ALL ? '' : value })
                     }}
                  >
                     <SelectTrigger
                        className="h-10"
                        aria-label={t('filterPriority')}
                     >
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>{t('anyPriority')}</SelectItem>
                        {PRIORITIES.map((option) => (
                           <SelectItem key={option} value={option}>
                              {t(`priority${option}`)}
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </Field>
            </div>

            <div className="mt-2 flex gap-2">
               <Button type="submit" size="sm">
                  <CheckIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                  {t('applyFilters')}
               </Button>
               {activeCount > 0 ? (
                  <Button
                     type="button"
                     size="sm"
                     variant="outline"
                     onClick={() => {
                        setQuery('')
                        router.push('/admin/tickets')
                     }}
                  >
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {t('clearFilters')}
                  </Button>
               ) : null}
            </div>
         </FiltersCard>
      </form>
   )
}
