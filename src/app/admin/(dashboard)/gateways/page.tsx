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
   CreditCardIcon,
   KeyRoundIcon,
   PlusIcon,
   SearchXIcon,
   WalletIcon,
   XCircleIcon,
} from 'lucide-react'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useEffect, useState } from 'react'

const PERSIAN_LOCALE = 'fa' as const
const ALL = '__all__'
const ADMIN_GATEWAYS = 'adminGateways' as const
const ERR_READ_FAILED = 'errReadFailed' as const
const ERR_SAVE_FAILED = 'errSaveFailed' as const
const ERR_DISABLE_FAILED = 'errDisableFailed' as const
const ERR_INVALID = 'errInvalid' as const
const ERR_NOT_FOUND = 'errNotFound' as const
const ERR_TITLE_EXISTS = 'errTitleExists' as const
const ERR_PENDING_TRANSACTIONS = 'errPendingTransactions' as const
const ERR_CREDENTIALS_REQUIRED = 'errCredentialsRequired' as const
const Q_CONST_URL_QUERY_PARAMS = 'q' as const
const STATUS = 'status' as const
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const PAGE = 'page' as const
const LIMIT_12 = 12
const ADMIN_GATEWAYS_2 = '/admin/gateways' as const
const API_ADMIN_PAYMENT_PROVIDERS = '/api/admin/payment-providers' as const
const PAYMENT_PROVIDERS_READ_FAILED_2 = 'PAYMENT_PROVIDERS_READ_FAILED' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const PAYMENT_PROVIDER_SAVE_FAILED_2 = 'PAYMENT_PROVIDER_SAVE_FAILED' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const PAYMENT_PROVIDER_DELETE_FAILED_2 =
   'PAYMENT_PROVIDER_DELETE_FAILED' as const
const EXPORT_COUNT = 'exportCount' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const CSV_FORMATS_XLSX_CSV_S = 'csv' as const
const TOTAL = 'total' as const
const SUCCESS = 'success' as const
const READY = 'ready' as const
const ALERT = 'alert' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const PREVIOUS = 'previous' as const
const NEXT = 'next' as const

interface Provider {
   id: string
   code: string | null
   title: string
   description: string | null
   websiteUrl: string | null
   isActive: boolean
   sandbox: boolean
   credentialsConfigured: boolean
   credentialsUpdatedAt: string | null
   ordersCount: number
}

const gatewayStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_GATEWAYS,
})

const MESSAGES: Record<string, string> = {
   PAYMENT_PROVIDERS_READ_FAILED: gatewayStaticT(ERR_READ_FAILED),
   PAYMENT_PROVIDER_SAVE_FAILED: gatewayStaticT(ERR_SAVE_FAILED),
   PAYMENT_PROVIDER_DELETE_FAILED: gatewayStaticT(ERR_DISABLE_FAILED),
   INVALID_PAYMENT_PROVIDER: gatewayStaticT(ERR_INVALID),
   PAYMENT_PROVIDER_NOT_FOUND: gatewayStaticT(ERR_NOT_FOUND),
   PAYMENT_PROVIDER_TITLE_EXISTS: gatewayStaticT(ERR_TITLE_EXISTS),
   GATEWAY_HAS_PENDING_TRANSACTIONS: gatewayStaticT(ERR_PENDING_TRANSACTIONS),
   GATEWAY_CREDENTIALS_REQUIRED_OR_ENCRYPTION_KEY_INVALID: gatewayStaticT(
      ERR_CREDENTIALS_REQUIRED
   ),
}

const messageFor = (code: string, fallback: string) =>
   MESSAGES[code] ?? fallback

const inputClass =
   'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export default function GatewaysPage() {
   return (
      <Suspense>
         <GatewaysContent />
      </Suspense>
   )
}

function GatewaysContent() {
   const t = useTranslations(MESSAGE_NAMESPACE.adminGateways)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const params = useSearchParams()
   const urlQuery = params.get(Q_CONST_URL_QUERY_PARAMS) ?? ''
   const [query, setQuery] = useSyncedState(urlQuery)
   const status = params.get(STATUS) ?? ''
   const activeCount =
      Number(Boolean(urlQuery)) +
      Number(status === ACTIVE || status === INACTIVE)
   const [providers, setProviders] = useState<Provider[]>([])
   const [defaultCod, setDefaultCod] = useState<{
      enabled: boolean
      inEffect: boolean
   } | null>(null)
   const [loading, setLoading] = useState(true)
   const [message, setMessage] = useState('')
   const [error, setError] = useState(false)

   const filtered = providers.filter((provider) => {
      const formatProviderTitleProviderCode = () => {
         const formatted = `${provider.title} ${provider.code ?? ''}` as const
         return formatted
      }
      const matchesQuery = formatProviderTitleProviderCode()
         .toLocaleLowerCase()
         .includes(urlQuery.trim().toLocaleLowerCase())
      const matchesStatus =
         (status !== ACTIVE && status !== INACTIVE) ||
         provider.isActive === (status === ACTIVE)
      return matchesQuery && matchesStatus
   })
   const rawPage = Number(params.get(PAGE))
   const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
   const totalPages = Math.max(1, Math.ceil(filtered.length / LIMIT_12))
   const visible = filtered.slice((page - 1) * LIMIT_12, page * LIMIT_12)
   const activeProviders = providers.filter(
      (provider) => provider.isActive
   ).length
   const readyProviders = providers.filter(
      (provider) => provider.isActive && provider.credentialsConfigured
   ).length

   function updateUrl(changes: Record<string, string>) {
      const next = new URLSearchParams(params.toString())
      for (const [key, value] of Object.entries(changes)) {
         if (value) next.set(key, value)
         else next.delete(key)
      }
      const search = next.toString()
      const formatAdminGatewaysSearch = () => {
         const formatted = `/admin/gateways?${search}` as const
         return formatted
      }
      router.push(search ? formatAdminGatewaysSearch() : ADMIN_GATEWAYS_2)
   }

   const load = useCallback(async () => {
      setLoading(true)
      try {
         const response = await fetch(API_ADMIN_PAYMENT_PROVIDERS, {
            cache: FETCH_CACHE_NO_STORE,
         })
         const data = await response.json()
         if (!response.ok)
            throw new Error(data.message || PAYMENT_PROVIDERS_READ_FAILED_2)
         setProviders(data)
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
      fetch('/api/admin/payment-providers/default', {
         cache: FETCH_CACHE_NO_STORE,
      })
         .then(async (response) => {
            if (response.ok) {
               const data = await response.json()
               if (typeof data?.enabled === 'boolean') setDefaultCod(data)
            }
         })
         .catch(() => null)
   }, [load])

   async function toggleDefaultCod() {
      if (!defaultCod) return
      const response = await fetch('/api/admin/payment-providers/default', {
         method: HTTP_PATCH_METHOD,
         headers: { 'content-type': JSON_CONTENT_TYPE },
         body: JSON.stringify({ enabled: !defaultCod.enabled }),
      })
      if (response.ok) setDefaultCod(await response.json())
   }

   async function toggle(provider: Provider) {
      try {
         const formatApiAdminPaymentProvidersProviderId = () => {
            const formatted =
               `/api/admin/payment-providers/${provider.id}` as const
            return formatted
         }
         const response = await fetch(
            formatApiAdminPaymentProvidersProviderId(),
            {
               method: HTTP_PATCH_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify({ isActive: !provider.isActive }),
            }
         )
         if (!response.ok) {
            const data = await response.json()
            throw new Error(data.message || PAYMENT_PROVIDER_SAVE_FAILED_2)
         }
         await load()
      } catch (error_) {
         setMessage(
            messageFor(
               error_ instanceof Error ? error_.message : '',
               t('errToggleFailed')
            )
         )
         setError(true)
      }
   }

   const [pendingDisable, setPendingDisable] = useState<Provider | null>(null)

   async function confirmDisable() {
      const provider = pendingDisable
      /* v8 ignore next -- the confirm button only exists while a provider is pending; the guard is defensive */
      if (!provider) return
      try {
         const formatApiAdminPaymentProvidersProviderId =
            `/api/admin/payment-providers/${provider.id}` as const
         const response = await fetch(
            formatApiAdminPaymentProvidersProviderId,
            { method: HTTP_DELETE_METHOD }
         )
         if (!response.ok) throw new Error(PAYMENT_PROVIDER_DELETE_FAILED_2)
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

   let defaultCodText = ''
   if (defaultCod?.enabled && defaultCod.inEffect)
      defaultCodText = t('defaultCodInEffect')
   else if (defaultCod?.enabled) defaultCodText = t('defaultCodSuppressed')
   else if (defaultCod) defaultCodText = t('defaultCodDisabled')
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
                     endpoint="/api/admin/payment-providers/export"
                     filename="payment-providers.csv"
                     label={commonT(EXPORT_COUNT, {
                        count: nf.format(filtered.length),
                     })}
                     formats={[XLSX, CSV_SEMICOLON, CSV_FORMATS_XLSX_CSV_S]}
                     params={{ q: urlQuery, status }}
                  />
                  <Button asChild>
                     <Link href="/admin/gateways/new">
                        <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />
                        {t('addGateway')}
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
                  value: nf.format(providers.length),
                  icon: CreditCardIcon,
               },
               {
                  id: ACTIVE,
                  label: t('statsActive'),
                  value: nf.format(activeProviders),
                  tone: SUCCESS,
                  icon: CheckCircle2Icon,
               },
               {
                  id: INACTIVE,
                  label: t('statsInactive'),
                  value: nf.format(providers.length - activeProviders),
                  icon: XCircleIcon,
               },
               {
                  id: READY,
                  label: t('statsReady'),
                  value: nf.format(readyProviders),
                  icon: KeyRoundIcon,
               },
            ]}
         />

         <AdminNote>{t('tabapayOnlyNotice')}</AdminNote>

         {defaultCod && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
               <div className="min-w-0 space-y-1">
                  <h2 className="font-bold">{t('defaultCodTitle')}</h2>
                  <p className="text-sm text-muted-foreground">
                     {defaultCodText}
                  </p>
               </div>
               <Button
                  type="button"
                  variant={defaultCod.enabled ? 'default' : 'outline'}
                  aria-pressed={defaultCod.enabled}
                  onClick={() => void toggleDefaultCod()}
               >
                  {t('defaultCodToggle')}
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
                  icon={activeCount ? SearchXIcon : WalletIcon}
                  title={activeCount ? t('noMatches') : t('empty')}
                  variant={activeCount ? NO_RESULTS : NO_DATA}
                  action={
                     activeCount ? (
                        <Button asChild size="sm" variant="outline">
                           <Link href="/admin/gateways">
                              {t('clearFilters')}
                           </Link>
                        </Button>
                     ) : (
                        <Button asChild size="sm">
                           <Link href="/admin/gateways/new">
                              {t('addGateway')}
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
                     <span>{t('columnGateway')}</span>
                     <span>{t('columnMode')}</span>
                     <span>{t('columnKey')}</span>
                     <span>{t('columnOrders')}</span>
                     <span>{t('columnActions')}</span>
                  </div>
                  <div className="divide-y divide-border">
                     {visible.map((provider) => {
                        const formatAdminGatewaysProviderId = () => {
                           const formatted =
                              `/admin/gateways/${provider.id}` as const
                           return formatted
                        }
                        return (
                           <article
                              key={provider.id}
                              className="grid grid-cols-1 gap-3 p-4 transition-colors hover:bg-muted/30 md:grid-cols-5 md:items-center"
                           >
                              <div className="min-w-0 space-y-1">
                                 <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="min-w-0 font-semibold break-words">
                                       {provider.title}
                                    </h3>
                                    <span className="rounded-full border px-2 py-0.5 text-xs">
                                       {provider.isActive
                                          ? t('active')
                                          : t('inactive')}
                                    </span>
                                 </div>
                                 <p className="text-xs break-all text-muted-foreground">
                                    {provider.code ?? t('customGateway')}
                                 </p>
                              </div>
                              <p className="text-sm">
                                 {provider.sandbox ? t('sandbox') : t('live')}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                 {provider.credentialsConfigured
                                    ? t('keyConfigured')
                                    : t('keyMissing')}
                              </p>
                              <p className="hidden text-sm text-muted-foreground md:block">
                                 {t('relatedOrders', {
                                    count: provider.ordersCount,
                                 })}
                              </p>
                              <div className="flex min-w-0 flex-wrap gap-2">
                                 <Link
                                    href={formatAdminGatewaysProviderId()}
                                    className="rounded-lg border px-3 py-2 text-xs"
                                 >
                                    {t('edit')}
                                 </Link>
                                 <ButtonBase
                                    type="button"
                                    onClick={() => {
                                       void toggle(provider)
                                    }}
                                    className="rounded-lg border px-3 py-2 text-xs"
                                 >
                                    {provider.isActive
                                       ? t('deactivate')
                                       : t('activate')}
                                 </ButtonBase>
                                 <ButtonBase
                                    type="button"
                                    onClick={() => {
                                       setPendingDisable(provider)
                                    }}
                                    disabled={!provider.isActive}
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
