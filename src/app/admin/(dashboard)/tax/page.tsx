'use client'

import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FiltersCard } from '@/components/admin/filters-card'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminNote } from '@/components/admin/shared/note'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { Button } from '@/components/admin/ui/button'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { useSyncedState } from '@/hooks/use-synced-state'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import {
   CheckCircle2Icon,
   PercentIcon,
   PlusIcon,
   ReceiptIcon,
   SearchXIcon,
   XCircleIcon,
} from 'lucide-react'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useEffect, useState } from 'react'

const PERSIAN_LOCALE = 'fa' as const
const ALL = '__all__'
const ADMIN_TAX = 'adminTax' as const
const ERR_READ_FAILED = 'errReadFailed' as const
const ERR_SAVE_FAILED = 'errSaveFailed' as const
const ERR_INVALID = 'errInvalid' as const
const ERR_NOT_FOUND = 'errNotFound' as const
const ERR_DISABLE_FAILED = 'errDisableFailed' as const
const PERCENT = 'percent' as const
const PERCENT_SCALE = 100
const Q_CONST_URL_QUERY_PARAMS = 'q' as const
const STATUS = 'status' as const
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const PAGE = 'page' as const
const LIMIT_12 = 12
const ADMIN_TAX_2 = '/admin/tax' as const
const API_ADMIN_TAX_RATES = '/api/admin/tax-rates' as const
const TAX_RATES_READ_FAILED_2 = 'TAX_RATES_READ_FAILED' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const TAX_RATE_SAVE_FAILED_2 = 'TAX_RATE_SAVE_FAILED' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const TAX_RATE_DELETE_FAILED_2 = 'TAX_RATE_DELETE_FAILED' as const
const EXPORT_COUNT = 'exportCount' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const CSV_FORMATS_XLSX_CSV_S = 'csv' as const
const TOTAL = 'total' as const
const SUCCESS = 'success' as const
const SHIPPING = 'shipping' as const
const ALERT = 'alert' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const PREVIOUS = 'previous' as const
const NEXT = 'next' as const

interface TaxRate {
   id: string
   title: string
   rate: number
   appliesToShipping: boolean
   isActive: boolean
   priority: number
   createdAt: string
}

const taxStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_TAX,
})

const MESSAGES: Record<string, string> = {
   TAX_RATES_READ_FAILED: taxStaticT(ERR_READ_FAILED),
   TAX_RATE_SAVE_FAILED: taxStaticT(ERR_SAVE_FAILED),
   INVALID_TAX_RATE: taxStaticT(ERR_INVALID),
   TAX_RATE_NOT_FOUND: taxStaticT(ERR_NOT_FOUND),
   TAX_RATE_DELETE_FAILED: taxStaticT(ERR_DISABLE_FAILED),
}

const messageFor = (code: string, fallback: string) =>
   MESSAGES[code] ?? fallback

const inputClass =
   'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
   maximumFractionDigits: 2,
})

/** `rate` is stored as a fraction; the operator reads a percentage. */
const rateLabel = (rate: number) =>
   taxStaticT(PERCENT, { value: nf.format(rate * PERCENT_SCALE) })

export default function TaxPage() {
   return (
      <Suspense>
         <TaxContent />
      </Suspense>
   )
}

function TaxContent() {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTax)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const params = useSearchParams()
   const urlQuery = params.get(Q_CONST_URL_QUERY_PARAMS) ?? ''
   const [query, setQuery] = useSyncedState(urlQuery)
   const status = params.get(STATUS) ?? ''
   const activeCount =
      Number(Boolean(urlQuery)) +
      Number(status === ACTIVE || status === INACTIVE)
   const [rates, setRates] = useState<TaxRate[]>([])
   const [loading, setLoading] = useState(true)
   const [message, setMessage] = useState('')
   const [error, setError] = useState(false)

   const filtered = rates.filter((rate) => {
      const matchesQuery = rate.title
         .toLocaleLowerCase()
         .includes(urlQuery.trim().toLocaleLowerCase())
      const matchesStatus =
         (status !== ACTIVE && status !== INACTIVE) ||
         rate.isActive === (status === ACTIVE)
      return matchesQuery && matchesStatus
   })
   const rawPage = Number(params.get(PAGE))
   const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
   const totalPages = Math.max(1, Math.ceil(filtered.length / LIMIT_12))
   const visible = filtered.slice((page - 1) * LIMIT_12, page * LIMIT_12)
   const activeRates = rates.filter((rate) => rate.isActive).length
   const shippingRates = rates.filter(
      (rate) => rate.isActive && rate.appliesToShipping
   ).length

   function updateUrl(changes: Record<string, string>) {
      const next = new URLSearchParams(params.toString())
      for (const [key, value] of Object.entries(changes)) {
         if (value) next.set(key, value)
         else next.delete(key)
      }
      const search = next.toString()
      const formatAdminTaxSearch = () => {
         const formatted = `/admin/tax?${search}` as const
         return formatted
      }
      router.push(search ? formatAdminTaxSearch() : ADMIN_TAX_2)
   }

   const load = useCallback(async () => {
      setLoading(true)
      try {
         const response = await fetch(API_ADMIN_TAX_RATES, {
            cache: FETCH_CACHE_NO_STORE,
         })
         const data = await response.json()
         if (!response.ok)
            throw new Error(data.message || TAX_RATES_READ_FAILED_2)
         setRates(data)
         setError(false)
      } catch (error_) {
         setMessage(
            messageFor(
               error_ instanceof Error ? error_.message : '',
               t('errReadFailed')
            )
         )
         setError(true)
      } finally {
         setLoading(false)
      }
   }, [t])

   useEffect(() => {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch; load() owns its own loading flag
      void load()
   }, [load])

   async function toggle(rate: TaxRate) {
      try {
         const formatApiAdminTaxRatesRateId = () => {
            const formatted = `/api/admin/tax-rates/${rate.id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminTaxRatesRateId(), {
            method: HTTP_PATCH_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ isActive: !rate.isActive }),
         })
         if (!response.ok) throw new Error(TAX_RATE_SAVE_FAILED_2)
         await load()
      } catch {
         setMessage(t('errToggleFailed'))
         setError(true)
      }
   }

   const [pendingDisable, setPendingDisable] = useState<TaxRate | null>(null)

   async function confirmDisable() {
      const rate = pendingDisable
      /* v8 ignore next -- the confirm button only exists while a rate is pending; the guard is defensive */
      if (!rate) return
      try {
         const formatApiAdminTaxRatesRateId = () => {
            const formatted = `/api/admin/tax-rates/${rate.id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminTaxRatesRateId(), {
            method: HTTP_DELETE_METHOD,
         })
         if (!response.ok) throw new Error(TAX_RATE_DELETE_FAILED_2)
         setMessage(t('disabledSuccess'))
         await load()
      } catch {
         setMessage(t('errDisableFailed'))
         setError(true)
      } finally {
         /* Close either way. On success the dialog has done its job; on failure
            leaving a modal open would hide the error behind it — Radix marks
            the rest of the page inert while a dialog is up. */
         setPendingDisable(null)
      }
   }

   const formatPendingDisableTitleTConfirmDisable = () => {
      const formatted =
         `${pendingDisable?.title} — ${t('confirmDisable')}` as const
      return formatted
   }
   return (
      <main className="space-y-4 py-5 sm:py-6" dir="rtl">
         <AdminPageHeader
            title={t('title')}
            description={t('subtitle')}
            actions={
               <>
                  <ExportMenu
                     count={filtered.length}
                     endpoint="/api/admin/tax-rates/export"
                     filename="tax-rates.csv"
                     label={commonT(EXPORT_COUNT, {
                        count: nf.format(filtered.length),
                     })}
                     formats={[XLSX, CSV_SEMICOLON, CSV_FORMATS_XLSX_CSV_S]}
                     params={{ q: urlQuery, status }}
                  />
                  <Button asChild>
                     <Link href="/admin/tax/new">
                        <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />
                        {t('addRate')}
                     </Link>
                  </Button>
               </>
            }
         />
         <AdminStats
            items={[
               {
                  id: TOTAL,
                  label: t('statsTotal'),
                  value: nf.format(rates.length),
                  icon: ReceiptIcon,
               },
               {
                  id: ACTIVE,
                  label: t('statsActive'),
                  value: nf.format(activeRates),
                  tone: SUCCESS,
                  icon: CheckCircle2Icon,
               },
               {
                  id: INACTIVE,
                  label: t('statsInactive'),
                  value: nf.format(rates.length - activeRates),
                  icon: XCircleIcon,
               },
               {
                  id: SHIPPING,
                  label: t('statsShipping'),
                  value: nf.format(shippingRates),
                  icon: PercentIcon,
               },
            ]}
         />

         <AdminNote>{t('multiRateNotice')}</AdminNote>

         {message && (
            <p
               role={error ? ALERT : STATUS}
               className="rounded-lg border p-3 text-sm"
            >
               {message}
            </p>
         )}

         <FiltersCard title={t('filtersTitle')} activeCount={activeCount}>
            <form
               className="grid gap-3 sm:grid-cols-3"
               onSubmit={(event) => {
                  event.preventDefault()
                  updateUrl({ q: query.trim(), page: '' })
               }}
            >
               <label className="space-y-1 text-sm sm:col-span-3">
                  <span>{t('filterSearch')}</span>
                  <ControlInput
                     className={inputClass}
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                  />
               </label>
               <label className="space-y-1 text-sm">
                  <span>{t('filterStatus')}</span>
                  <Select
                     dir="rtl"
                     value={status || ALL}
                     onValueChange={(value) => {
                        updateUrl({
                           status: value === ALL ? '' : value,
                           page: '',
                        })
                     }}
                  >
                     <SelectTrigger
                        aria-label={t('filterStatus')}
                        className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                     >
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>{t('filterAll')}</SelectItem>
                        <SelectItem value="active">{t('active')}</SelectItem>
                        <SelectItem value="inactive">
                           {t('inactive')}
                        </SelectItem>
                     </SelectContent>
                  </Select>
               </label>
               <div className="flex gap-2 sm:col-span-3">
                  <Button type="submit" size="sm">
                     {t('applyFilters')}
                  </Button>
                  <Button
                     type="button"
                     size="sm"
                     variant="outline"
                     onClick={() => {
                        setQuery('')
                        /* Through `updateUrl` so this path shares the one
                           place that writes the query string. */
                        updateUrl({ q: '', status: '', page: '' })
                     }}
                  >
                     {t('clearFilters')}
                  </Button>
               </div>
            </form>
         </FiltersCard>

         <section className="space-y-3">
            <h2 className="text-lg font-semibold">
               {t('registeredHeading', { count: filtered.length })}
            </h2>
            {loading && (
               <p className="text-sm text-muted-foreground">{t('loading')}</p>
            )}
            {!loading && filtered.length === 0 && (
               <AdminEmptyState
                  icon={activeCount ? SearchXIcon : ReceiptIcon}
                  title={activeCount ? t('noMatches') : t('empty')}
                  variant={activeCount ? NO_RESULTS : NO_DATA}
                  action={
                     activeCount ? (
                        <Button asChild size="sm" variant="outline">
                           <Link href="/admin/tax">{t('clearFilters')}</Link>
                        </Button>
                     ) : (
                        <Button asChild size="sm">
                           <Link href="/admin/tax/new">{t('addRate')}</Link>
                        </Button>
                     )
                  }
               />
            )}
            {!loading && visible.length > 0 && (
               <div className="bg-card overflow-x-auto rounded-lg border border-border">
                  <div
                     aria-hidden="true"
                     className="hidden grid-cols-5 gap-3 bg-secondary/50 px-4 py-3 text-2xs font-semibold text-muted-foreground md:grid"
                  >
                     <span>{t('columnRate')}</span>
                     <span>{t('columnPercent')}</span>
                     <span>{t('columnShipping')}</span>
                     <span>{t('columnPriority')}</span>
                     <span>{t('columnActions')}</span>
                  </div>
                  <div className="divide-y divide-border">
                     {visible.map((rate) => {
                        const formatAdminTaxRateId = () => {
                           const formatted = `/admin/tax/${rate.id}` as const
                           return formatted
                        }
                        return (
                           <article
                              key={rate.id}
                              className="grid gap-3 p-4 transition-colors hover:bg-muted/30 md:grid-cols-5 md:items-center"
                           >
                              <div className="min-w-0 space-y-1">
                                 <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="font-semibold">
                                       {rate.title}
                                    </h3>
                                    <span className="rounded-full border px-2 py-0.5 text-xs">
                                       {rate.isActive
                                          ? t('active')
                                          : t('inactive')}
                                    </span>
                                 </div>
                              </div>
                              <p className="text-sm font-semibold">
                                 {rateLabel(rate.rate)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                 {rate.appliesToShipping
                                    ? t('shippingIncluded')
                                    : t('shippingExcluded')}
                              </p>
                              <p className="hidden text-sm text-muted-foreground md:block">
                                 {nf.format(rate.priority)}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                 <Link
                                    href={formatAdminTaxRateId()}
                                    className="rounded-lg border px-3 py-2 text-xs"
                                 >
                                    {t('edit')}
                                 </Link>
                                 <ButtonBase
                                    type="button"
                                    onClick={() => {
                                       void toggle(rate)
                                    }}
                                    className="rounded-lg border px-3 py-2 text-xs"
                                 >
                                    {rate.isActive
                                       ? t('deactivate')
                                       : t('activate')}
                                 </ButtonBase>
                                 <ButtonBase
                                    type="button"
                                    onClick={() => {
                                       setPendingDisable(rate)
                                    }}
                                    disabled={!rate.isActive}
                                    className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40"
                                 >
                                    {t('deleteStop')}
                                 </ButtonBase>
                              </div>
                           </article>
                        )
                     })}
                  </div>
               </div>
            )}
            <div className="flex items-center justify-between text-sm">
               <span className="text-muted-foreground">
                  {t('pageOf', {
                     page: nf.format(page),
                     totalPages: nf.format(totalPages),
                  })}
               </span>
               <div className="flex gap-2">
                  <Button
                     variant="outline"
                     size="sm"
                     disabled={page <= 1}
                     onClick={() => {
                        updateUrl({ page: String(page - 1) })
                     }}
                  >
                     {commonT(PREVIOUS)}
                  </Button>
                  <Button
                     variant="outline"
                     size="sm"
                     disabled={page >= totalPages}
                     onClick={() => {
                        updateUrl({ page: String(page + 1) })
                     }}
                  >
                     {commonT(NEXT)}
                  </Button>
               </div>
            </div>
         </section>

         <ConfirmDialog
            open={pendingDisable !== null}
            onOpenChange={(open) => {
               /* v8 ignore next -- radix only emits close events for a controlled dialog */
               if (!open) setPendingDisable(null)
            }}
            title={t('deleteStop')}
            description={
               pendingDisable
                  ? formatPendingDisableTitleTConfirmDisable()
                  : t('confirmDisable')
            }
            confirmLabel={t('deleteStop')}
            onConfirm={() => {
               void confirmDisable()
            }}
         />
      </main>
   )
}
