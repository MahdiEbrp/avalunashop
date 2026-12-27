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
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import messages from '@/message/fa.json'
import {
   CheckCircle2Icon,
   PackageIcon,
   PlusIcon,
   SearchXIcon,
   TruckIcon,
   XCircleIcon,
} from 'lucide-react'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useEffect, useState } from 'react'

import { CarrierMappings } from './components/carrier-mappings'

const PERSIAN_LOCALE = 'fa' as const
const ALL = '__all__'
const ADMIN_SHIPPING = 'adminShipping' as const
const COMMON = 'common' as const
const ERR_READ_FAILED = 'errReadFailed' as const
const ERR_SAVE_FAILED = 'errSaveFailed' as const
const ERR_INVALID = 'errInvalid' as const
const ERR_CODE_EXISTS = 'errCodeExists' as const
const ERR_NOT_FOUND = 'errNotFound' as const
const ERR_THRESHOLD_REQUIRED = 'errThresholdRequired' as const
const ERR_THRESHOLD_NOT_APPLICABLE = 'errThresholdNotApplicable' as const
const ERR_CARRIER_UNAVAILABLE = 'errCarrierUnavailable' as const
const TYPE_FLAT_RATE = 'typeFlatRate' as const
const TYPE_FREE = 'typeFree' as const
const TYPE_FREE_ABOVE = 'typeFreeAbove' as const
const TYPE_CARRIER = 'typeCarrier' as const
const FREE = 'Free' as const
const FREE_2 = 'free' as const
const FREE_ABOVE = 'FreeAbove' as const
const FREE_ABOVE_SUMMARY = 'freeAboveSummary' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const TOMAN = 'toman' as const
const STRING_CONST_URL_QUERY_PARAMS = 'q' as const
const STATUS = 'status' as const
const TYPE = 'type' as const
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const FLAT_RATE = 'FlatRate' as const
const CARRIER_CALCULATED = 'CarrierCalculated' as const
const PAGE = 'page' as const
const CONST_TOTAL_PAGES_MATH_MA_12 = 12
const ADMIN_SHIPPING_2 = '/admin/shipping' as const
const API_ADMIN_SHIPPING_METHODS = '/api/admin/shipping-methods' as const
const SHIPPING_METHODS_READ_FAILED_2 = 'SHIPPING_METHODS_READ_FAILED' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const SHIPPING_METHOD_SAVE_FAILED_2 = 'SHIPPING_METHOD_SAVE_FAILED' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const EXPORT_COUNT = 'exportCount' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const STRING_FORMATS_XLSX_CSV_S = 'csv' as const
const TOTAL = 'total' as const
const SUCCESS = 'success' as const
const ORDERS = 'orders' as const
const ALERT = 'alert' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const LIST_SEPARATOR = 'listSeparator' as const
const PREVIOUS = 'previous' as const
const NEXT = 'next' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_shipping_page' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface Method {
   id: string
   code: string
   title: string
   description: string | null
   type: 'FlatRate' | 'Free' | 'FreeAbove' | 'CarrierCalculated'
   amount: number
   freeAbove: number | null
   isActive: boolean
   sortOrder: number
   allowedCities: string[]
   _count?: { orders: number }
}

const shippingStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_SHIPPING,
})
const commonStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})

/* The API answers with stable codes; the operator reads Persian. */
const MESSAGES: Record<string, string> = {
   SHIPPING_METHODS_READ_FAILED: shippingStaticT(ERR_READ_FAILED),
   SHIPPING_METHOD_SAVE_FAILED: shippingStaticT(ERR_SAVE_FAILED),
   INVALID_SHIPPING_METHOD: shippingStaticT(ERR_INVALID),
   SHIPPING_METHOD_CODE_EXISTS: shippingStaticT(ERR_CODE_EXISTS),
   SHIPPING_METHOD_NOT_FOUND: shippingStaticT(ERR_NOT_FOUND),
   FREE_THRESHOLD_REQUIRED: shippingStaticT(ERR_THRESHOLD_REQUIRED),
   FREE_THRESHOLD_NOT_APPLICABLE: shippingStaticT(ERR_THRESHOLD_NOT_APPLICABLE),
   CARRIER_RATE_UNAVAILABLE: shippingStaticT(ERR_CARRIER_UNAVAILABLE),
}

const messageFor = (code: string, fallback: string) =>
   MESSAGES[code] ?? fallback

const inputClass =
   'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary'
const methodLabel = (type: Method['type']) =>
   ({
      FlatRate: shippingStaticT(TYPE_FLAT_RATE),
      Free: shippingStaticT(TYPE_FREE),
      FreeAbove: shippingStaticT(TYPE_FREE_ABOVE),
      CarrierCalculated: shippingStaticT(TYPE_CARRIER),
   })[type]

function priceLabel(method: Method) {
   if (method.type === FREE) return shippingStaticT(FREE_2)
   if (method.type === FREE_ABOVE) {
      return shippingStaticT(FREE_ABOVE_SUMMARY, {
         threshold: (method.freeAbove ?? 0).toLocaleString(
            PERSIAN_REGION_LOCALE
         ),
         amount: method.amount.toLocaleString(PERSIAN_REGION_LOCALE),
      })
   }
   return commonStaticT(TOMAN, {
      amount: method.amount.toLocaleString(PERSIAN_REGION_LOCALE),
   })
}

export default function ShippingPage() {
   return (
      <Suspense>
         <ShippingContent />
      </Suspense>
   )
}

function ShippingContent() {
   const t = useTranslations(MESSAGE_NAMESPACE.adminShipping)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const params = useSearchParams()
   const urlQuery = params.get(STRING_CONST_URL_QUERY_PARAMS) ?? ''
   const [query, setQuery] = useSyncedState(urlQuery)
   const status = params.get(STATUS) ?? ''
   const type = params.get(TYPE) ?? ''
   const activeCount =
      Number(Boolean(urlQuery)) +
      Number(status === ACTIVE || status === INACTIVE) +
      Number(
         (
            [FLAT_RATE, FREE, FREE_ABOVE, CARRIER_CALCULATED] as string[]
         ).includes(type)
      )
   const [methods, setMethods] = useState<Method[]>([])
   const [defaultPostpaid, setDefaultPostpaid] = useState<{
      enabled: boolean
      inEffect: boolean
   } | null>(null)
   const [loading, setLoading] = useState(true)
   const [message, setMessage] = useState('')
   const [error, setError] = useState(false)

   const filtered = methods.filter((method) => {
      const formatMethodTitleMethodCodeLine182 = () => {
         const formatted = `${method.title} ${method.code}` as const
         return formatted
      }
      const matchesQuery = formatMethodTitleMethodCodeLine182()
         .toLocaleLowerCase()
         .includes(urlQuery.trim().toLocaleLowerCase())
      const matchesStatus =
         (status !== ACTIVE && status !== INACTIVE) ||
         method.isActive === (status === ACTIVE)
      const matchesType =
         !(
            [FLAT_RATE, FREE, FREE_ABOVE, CARRIER_CALCULATED] as string[]
         ).includes(type) || method.type === type
      return matchesQuery && matchesStatus && matchesType
   })
   const rawPage = Number(params.get(PAGE))
   const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
   const totalPages = Math.max(
      1,
      Math.ceil(filtered.length / CONST_TOTAL_PAGES_MATH_MA_12)
   )
   const visible = filtered.slice(
      (page - 1) * CONST_TOTAL_PAGES_MATH_MA_12,
      page * CONST_TOTAL_PAGES_MATH_MA_12
   )
   const activeMethods = methods.filter((method) => method.isActive).length
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

   function updateUrl(changes: Record<string, string>) {
      const next = new URLSearchParams(params.toString())
      for (const [key, value] of Object.entries(changes)) {
         if (value) next.set(key, value)
         else next.delete(key)
      }
      const search = next.toString()
      const formatAdminShippingLine208 = () => {
         const formatted = `/admin/shipping?${search}` as const
         return formatted
      }
      router.push(search ? formatAdminShippingLine208() : ADMIN_SHIPPING_2)
   }

   const load = useCallback(async () => {
      setLoading(true)
      try {
         const response = await fetch(API_ADMIN_SHIPPING_METHODS, {
            cache: FETCH_CACHE_NO_STORE,
         })
         const data = await response.json()
         if (!response.ok)
            throw new Error(data.message || SHIPPING_METHODS_READ_FAILED_2)
         setMethods(data)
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
      fetch('/api/admin/shipping-methods/default', {
         cache: FETCH_CACHE_NO_STORE,
      })
         .then(async (response) => {
            if (response.ok) {
               const data = await response.json()
               if (typeof data?.enabled === 'boolean') setDefaultPostpaid(data)
            }
         })
         .catch(() => null)
   }, [load])

   async function toggleDefaultPostpaid() {
      if (!defaultPostpaid) return
      const response = await fetch('/api/admin/shipping-methods/default', {
         method: HTTP_PATCH_METHOD,
         headers: { 'content-type': JSON_CONTENT_TYPE },
         body: JSON.stringify({ enabled: !defaultPostpaid.enabled }),
      })
      if (response.ok) setDefaultPostpaid(await response.json())
   }

   async function toggle(method: Method) {
      try {
         const formatApiAdminShippingMethodsLine243 = () => {
            const formatted =
               `/api/admin/shipping-methods/${method.id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminShippingMethodsLine243(), {
            method: HTTP_PATCH_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ isActive: !method.isActive }),
         })
         if (!response.ok) throw new Error(SHIPPING_METHOD_SAVE_FAILED_2)
         await load()
      } catch {
         setMessage(t('errToggleFailed'))
         setError(true)
      }
   }

   /* The dialog collects the method and the confirm carries its name, so the
      user reads «حذف روش ارسال» plus which method — something a native
      `confirm()` cannot do. */
   const [pendingDisable, setPendingDisable] = useState<Method | null>(null)

   async function confirmDisable() {
      const method = pendingDisable
      /* v8 ignore next -- the confirm button only exists while a method is pending; the guard is defensive */
      if (!method) return
      try {
         const formatApiAdminShippingMethodsLine269 =
            `/api/admin/shipping-methods/${method.id}` as const
         const response = await fetch(formatApiAdminShippingMethodsLine269, {
            method: HTTP_DELETE_METHOD,
         })
         if (!response.ok) throw new Error(SHIPPING_METHOD_SAVE_FAILED_2)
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

   let defaultPostpaidText = ''
   if (defaultPostpaid?.enabled && defaultPostpaid.inEffect)
      defaultPostpaidText = t('defaultPostpaidInEffect')
   else if (defaultPostpaid?.enabled)
      defaultPostpaidText = t('defaultPostpaidSuppressed')
   else if (defaultPostpaid) defaultPostpaidText = t('defaultPostpaidDisabled')
   const formatPendingDisableTitleTConfirmDisableLine595 = () => {
      const formatted =
         `${pendingDisable?.title ?? ''} — ${t('confirmDisable')}` as const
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
                     endpoint="/api/admin/shipping-methods/export"
                     filename="shipping-methods.csv"
                     label={commonT(EXPORT_COUNT, {
                        count: nf.format(filtered.length),
                     })}
                     formats={[XLSX, CSV_SEMICOLON, STRING_FORMATS_XLSX_CSV_S]}
                     params={{ q: urlQuery, status, type }}
                  />
                  <Button asChild>
                     <Link href="/admin/shipping/new">
                        <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />
                        {t('addMethod')}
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
                  value: nf.format(methods.length),
                  icon: TruckIcon,
               },
               {
                  id: ACTIVE,
                  label: t('statsActive'),
                  value: nf.format(activeMethods),
                  tone: SUCCESS,
                  icon: CheckCircle2Icon,
               },
               {
                  id: INACTIVE,
                  label: t('statsInactive'),
                  value: nf.format(methods.length - activeMethods),
                  icon: XCircleIcon,
               },
               {
                  id: ORDERS,
                  label: t('statsOrders'),
                  value: nf.format(
                     methods.reduce(
                        (sum, method) => sum + (method._count?.orders ?? 0),
                        0
                     )
                  ),
                  icon: PackageIcon,
               },
            ]}
         />

         {/* Live carrier pricing is not connected: the operator must know that
             every method here is a hand-entered rate, or they will wait for a
             quote the shop cannot produce. */}
         <AdminNote>{t('manualOnlyNotice')}</AdminNote>

         {defaultPostpaid && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
               <div className="min-w-0 space-y-1">
                  <h2 className="font-bold">{t('defaultPostpaidTitle')}</h2>
                  <p className="text-sm text-muted-foreground">
                     {defaultPostpaidText}
                  </p>
               </div>
               <Button
                  type="button"
                  variant={defaultPostpaid.enabled ? 'default' : 'outline'}
                  aria-pressed={defaultPostpaid.enabled}
                  onClick={() => void toggleDefaultPostpaid()}
               >
                  {t('defaultPostpaidToggle')}
               </Button>
            </section>
         )}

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
               <label className="space-y-1 text-sm">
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
               <label className="space-y-1 text-sm">
                  <span>{t('filterType')}</span>
                  <Select
                     dir="rtl"
                     value={type || ALL}
                     onValueChange={(value) => {
                        updateUrl({
                           type: value === ALL ? '' : value,
                           page: '',
                        })
                     }}
                  >
                     <SelectTrigger
                        aria-label={t('filterType')}
                        className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                     >
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        <SelectItem value={ALL}>
                           {t('filterAllTypes')}
                        </SelectItem>
                        <SelectItem value="FlatRate">
                           {t('typeFlatRate')}
                        </SelectItem>
                        <SelectItem value="Free">{t('typeFree')}</SelectItem>
                        <SelectItem value="FreeAbove">
                           {t('typeFreeAbove')}
                        </SelectItem>
                        <SelectItem value="CarrierCalculated">
                           {t('typeCarrier')}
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
                        router.push(ADMIN_SHIPPING_2)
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
                  icon={activeCount ? SearchXIcon : TruckIcon}
                  title={activeCount ? t('noMatches') : t('empty')}
                  variant={activeCount ? NO_RESULTS : NO_DATA}
                  action={
                     activeCount ? (
                        <Button asChild size="sm" variant="outline">
                           <Link href="/admin/shipping">
                              {t('clearFilters')}
                           </Link>
                        </Button>
                     ) : (
                        <Button asChild size="sm">
                           <Link href="/admin/shipping/new">
                              {t('addMethod')}
                           </Link>
                        </Button>
                     )
                  }
               />
            )}
            {!loading && visible.length > 0 && (
               <div className="bg-card max-w-full min-w-0 overflow-hidden rounded-lg border border-border">
                  <div
                     aria-hidden="true"
                     className="hidden grid-cols-5 gap-3 bg-secondary/50 px-4 py-3 text-2xs font-semibold text-muted-foreground md:grid"
                  >
                     <span>{t('columnMethod')}</span>
                     <span>{t('columnPrice')}</span>
                     <span>{t('columnCities')}</span>
                     <span>{t('columnOrders')}</span>
                     <span>{t('columnActions')}</span>
                  </div>
                  <div className="divide-y divide-border">
                     {visible.map((method) => {
                        const formatAdminShippingLine521 = () => {
                           const formatted =
                              `/admin/shipping/${method.id}` as const
                           return formatted
                        }
                        return (
                           <article
                              key={method.id}
                              className="grid grid-cols-1 gap-3 p-4 transition-colors hover:bg-muted/30 md:grid-cols-5 md:items-center"
                           >
                              <div className="min-w-0 space-y-1">
                                 <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="min-w-0 font-semibold break-words">
                                       {method.title}
                                    </h3>
                                    <span className="rounded-full border px-2 py-0.5 text-xs">
                                       {method.isActive
                                          ? t('active')
                                          : t('inactive')}
                                    </span>
                                 </div>
                                 <p className="text-xs break-all text-muted-foreground">
                                    {method.code}
                                    {runtimeT('textLine431')}
                                    {methodLabel(method.type)}
                                 </p>
                              </div>
                              <p className="min-w-0 text-sm break-words">
                                 {priceLabel(method)}
                              </p>
                              <p className="min-w-0 text-xs break-words text-muted-foreground">
                                 {method.allowedCities.length > 0
                                    ? method.allowedCities.join(
                                         commonT(LIST_SEPARATOR)
                                      )
                                    : t('allCities')}{' '}
                                 <span className="md:hidden">
                                    {runtimeT('textLine441')}{' '}
                                    {t('relatedOrders', {
                                       count: method._count?.orders ?? 0,
                                    })}
                                 </span>
                              </p>
                              <p className="hidden text-sm text-muted-foreground md:block">
                                 {t('relatedOrders', {
                                    count: method._count?.orders ?? 0,
                                 })}
                              </p>
                              <div className="flex min-w-0 flex-wrap gap-2">
                                 {method.type === CARRIER_CALCULATED ? (
                                    <ButtonBase
                                       type="button"
                                       disabled
                                       className="rounded-lg border px-3 py-2 text-xs opacity-40"
                                    >
                                       {t('edit')}
                                    </ButtonBase>
                                 ) : (
                                    <Link
                                       href={formatAdminShippingLine521()}
                                       className="rounded-lg border px-3 py-2 text-xs"
                                    >
                                       {t('edit')}
                                    </Link>
                                 )}
                                 <ButtonBase
                                    type="button"
                                    onClick={() => {
                                       void toggle(method)
                                    }}
                                    className="rounded-lg border px-3 py-2 text-xs"
                                 >
                                    {method.isActive
                                       ? t('deactivate')
                                       : t('activate')}
                                 </ButtonBase>
                                 <ButtonBase
                                    type="button"
                                    onClick={() => {
                                       setPendingDisable(method)
                                    }}
                                    disabled={!method.isActive}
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

         <details className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer text-sm font-semibold">
               {t('advancedMappingTools')}
            </summary>
            <p className="mt-2 text-sm text-muted-foreground">
               {t('advancedMappingDescription')}
            </p>
            <div className="mt-4">
               <CarrierMappings />
            </div>
         </details>

         <ConfirmDialog
            open={pendingDisable !== null}
            onOpenChange={(open) => {
               /* v8 ignore next -- radix only emits close events for a controlled dialog */
               if (!open) setPendingDisable(null)
            }}
            title={t('deleteStop')}
            description={
               pendingDisable
                  ? formatPendingDisableTitleTConfirmDisableLine595()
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
