'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { AdminNote } from '@/components/admin/shared/note'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ControlInput } from '@/components/ui/control-input'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

import { CoveragePicker, splitLegacyAllowedCities } from './coverage-picker'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_SHIPPING = 'adminShipping' as const
const COMMON = 'common' as const
const ERR_SAVE_FAILED = 'errSaveFailed' as const
const ERR_INVALID = 'errInvalid' as const
const ERR_CODE_EXISTS = 'errCodeExists' as const
const ERR_NOT_FOUND = 'errNotFound' as const
const ERR_THRESHOLD_REQUIRED = 'errThresholdRequired' as const
const ERR_THRESHOLD_NOT_APPLICABLE = 'errThresholdNotApplicable' as const
const ERR_CARRIER_UNAVAILABLE = 'errCarrierUnavailable' as const
const SAVING = 'saving' as const
const SAVE_CHANGES = 'saveChanges' as const
const ADD_METHOD = 'addMethod' as const
const FREE_ABOVE = 'FreeAbove' as const
const API_ADMIN_SHIPPING_METHODS = '/api/admin/shipping-methods' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const SHIPPING_METHOD_SAVE_FAILED_2 = 'SHIPPING_METHOD_SAVE_FAILED' as const
const ADMIN_SHIPPING_2 = '/admin/shipping' as const
const FREE = 'Free' as const
const CANCEL = 'cancel' as const

interface Draft {
   code: string
   title: string
   description: string
   type: 'FlatRate' | 'Free' | 'FreeAbove'
   amount: string
   freeAbove: string
   sortOrder: string
   legacyAllowedCities: string[]
   allowedProvinceIds: string[]
   allowedCityIds: string[]
}

interface SubmitEvent {
   preventDefault: () => void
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

function submitLabel(saving: boolean, editingId: string) {
   if (saving) return shippingStaticT(SAVING)
   return editingId ? commonStaticT(SAVE_CHANGES) : shippingStaticT(ADD_METHOD)
}

const emptyDraft: Draft = {
   code: '',
   title: '',
   description: '',
   type: 'FlatRate',
   amount: '0',
   freeAbove: '',
   sortOrder: '0',
   legacyAllowedCities: [],
   allowedProvinceIds: [],
   allowedCityIds: [],
}

const inputClass =
   'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/* An empty numeric field keeps its old meaning (zero on save); a filled one
   must be a non-negative integer, as the native step/min used to enforce. */
const isNonNegativeInt = (value: string) =>
   value.trim() === '' ||
   (Number.isInteger(Number(value)) && Number(value) >= 0)

export interface ShippingFormData {
   id: string
   code: string
   title: string
   description: string | null
   type: Draft['type']
   amount: number
   freeAbove: number | null
   sortOrder: number
   allowedCities: string[]
   allowedProvinceIds?: string[]
   allowedCityIds?: string[]
}

export function ShippingForm({
   initialData,
}: Readonly<{ initialData?: ShippingFormData }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminShipping)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const editingId = initialData?.id ?? ''
   const [draft, setDraft] = useState<Draft>(
      initialData
         ? {
              code: initialData.code,
              title: initialData.title,
              description: initialData.description ?? '',
              type: initialData.type,
              amount: String(initialData.amount),
              freeAbove:
                 initialData.freeAbove == null
                    ? ''
                    : String(initialData.freeAbove),
              sortOrder: String(initialData.sortOrder),
              ...(() => {
                 const split = splitLegacyAllowedCities(
                    initialData.allowedCities,
                    initialData.allowedCityIds ?? []
                 )
                 return {
                    legacyAllowedCities: split.legacyCities,
                    allowedProvinceIds: initialData.allowedProvinceIds ?? [],
                    allowedCityIds: split.cityIds,
                 }
              })(),
           }
         : emptyDraft
   )
   const [saving, setSaving] = useState(false)
   const [message, setMessage] = useState('')

   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const [initialDraft] = useState(draft)
   const [attempted, setAttempted] = useState<ReadonlySet<string>>(new Set())
   useUnsavedChangesGuard(
      JSON.stringify(draft) !== JSON.stringify(initialDraft) && !saving,
      commonT('unsavedChanges')
   )

   const codeValid = draft.code
      .trim()
      .toLowerCase()
      .split('-')
      .every((part) => /^[a-z0-9]+$/.test(part))
   const basicValid =
      codeValid &&
      draft.title.trim().length >= 2 &&
      draft.title.trim().length <= 100 &&
      draft.description.length <= 500
   const pricingValid =
      isNonNegativeInt(draft.amount) &&
      isNonNegativeInt(draft.sortOrder) &&
      (draft.type !== FREE_ABOVE ||
         (draft.freeAbove.trim() !== '' && isNonNegativeInt(draft.freeAbove)))

   const validateStep = (id: string, valid: boolean) => {
      setAttempted((previous) => new Set(previous).add(id))
      setMessage(valid ? '' : t('errInvalid'))
      return valid
   }

   async function save(event: SubmitEvent) {
      event.preventDefault()
      /* Only the review step is mounted at submit time, so the native
         required/pattern checks of earlier steps no longer run; re-check
         every step here instead of sending an invalid payload. */
      if (!basicValid || !pricingValid) {
         setAttempted(new Set(['basic', 'pricing']))
         setMessage(t('errInvalid'))
         return
      }
      setSaving(true)
      setMessage('')

      const payload = {
         code: draft.code.trim().toLowerCase(),
         title: draft.title.trim(),
         description: draft.description.trim() || null,
         type: draft.type,
         amount: Number(draft.amount || 0),
         freeAbove: draft.type === FREE_ABOVE ? Number(draft.freeAbove) : null,
         sortOrder: Number(draft.sortOrder || 0),
         ...(editingId ? {} : { isActive: true }),
         allowedCities: draft.legacyAllowedCities,
         allowedProvinceIds: draft.allowedProvinceIds,
         allowedCityIds: draft.allowedCityIds,
      }

      try {
         const formatApiAdminShippingMethodsLine179 = () => {
            const formatted =
               `/api/admin/shipping-methods/${editingId}` as const
            return formatted
         }
         const response = await fetch(
            editingId
               ? formatApiAdminShippingMethodsLine179()
               : API_ADMIN_SHIPPING_METHODS,
            {
               method: editingId ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify(payload),
            }
         )
         const result = await response.json()
         if (!response.ok)
            throw new Error(result.message || SHIPPING_METHOD_SAVE_FAILED_2)
         toast.success(t('savedSuccess'))
         router.push(ADMIN_SHIPPING_2)
         router.refresh()
      } catch (error_) {
         setMessage(
            messageFor(
               error_ instanceof Error ? error_.message : '',
               t('errSaveFailed')
            )
         )
      } finally {
         setSaving(false)
      }
   }

   const typeLabels: Record<Draft['type'], string> = {
      FlatRate: t('typeFlatRate'),
      Free: t('typeFree'),
      FreeAbove: t('typeFreeAbove'),
   }
   const coverageSummary = [
      ...(draft.allowedProvinceIds.length > 0
         ? [
              t('coverageSelectedProvinces', {
                 count: nf.format(draft.allowedProvinceIds.length),
              }),
           ]
         : []),
      ...(draft.allowedCityIds.length > 0
         ? [
              t('coverageSelectedCities', {
                 count: nf.format(draft.allowedCityIds.length),
              }),
           ]
         : []),
      ...draft.legacyAllowedCities,
   ].join('، ')
   const reviewRows: [string, string][] = [
      [t('codeLabel'), draft.code.trim().toLowerCase()],
      [t('displayTitleLabel'), draft.title.trim()],
      [t('typeLabel'), typeLabels[draft.type]],
      [
         t('amountLabel'),
         draft.type === FREE ? t('free') : nf.format(Number(draft.amount || 0)),
      ],
      ...(draft.type === FREE_ABOVE
         ? [
              [
                 t('freeAboveLabel'),
                 nf.format(Number(draft.freeAbove || 0)),
              ] as [string, string],
           ]
         : []),
      [t('sortOrderLabel'), nf.format(Number(draft.sortOrder || 0))],
      [t('coverageLabel'), coverageSummary || t('coverageAll')],
      ...(draft.description.trim()
         ? [
              [t('descriptionLabel'), draft.description.trim()] as [
                 string,
                 string,
              ],
           ]
         : []),
   ]

   return (
      <main className="space-y-4 py-5 sm:py-6" dir="rtl">
         <AdminPageHeader
            title={editingId ? t('editMethod') : t('addMethod')}
            backHref="/admin/shipping"
            backLabel={t('title')}
         />
         <AdminNote>{t('manualOnlyNotice')}</AdminNote>
         {message && (
            <p role="alert" className="rounded-lg border p-3 text-sm">
               {message}
            </p>
         )}
         <form
            onSubmit={(event) => {
               void save(event)
            }}
            className="grid grid-cols-1 gap-4"
         >
            {/* Each step's content is keyed so switching steps remounts it:
                otherwise React reuses the first field's DOM node for the
                next step's first field and carries focus/value state over. */}
            <AdminWizard
               editMode={Boolean(editingId)}
               loading={saving}
               submitLabel={submitLabel(saving, editingId)}
               steps={[
                  {
                     id: 'basic',
                     label: wizardT('basicInfo'),
                     validate: () => validateStep('basic', basicValid),
                     hasError: attempted.has('basic') && !basicValid,
                     content: (
                        <div
                           key="basic"
                           className="grid grid-cols-1 gap-4 sm:grid-cols-2"
                        >
                           <label className="space-y-1 text-sm">
                              <span>{t('codeLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 required
                                 pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                                 value={draft.code}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       code: event.target.value,
                                    })
                                 }}
                              />
                           </label>
                           <label className="space-y-1 text-sm">
                              <span>{t('displayTitleLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 required
                                 minLength={2}
                                 maxLength={100}
                                 value={draft.title}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       title: event.target.value,
                                    })
                                 }}
                              />
                           </label>
                           <label className="space-y-1 text-sm sm:col-span-2">
                              <span>{t('descriptionLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 value={draft.description}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       description: event.target.value,
                                    })
                                 }}
                                 maxLength={500}
                              />
                           </label>
                        </div>
                     ),
                  },
                  {
                     id: 'pricing',
                     label: wizardT('pricing'),
                     validate: () => validateStep('pricing', pricingValid),
                     hasError: attempted.has('pricing') && !pricingValid,
                     content: (
                        <div
                           key="pricing"
                           className="grid grid-cols-1 gap-4 sm:grid-cols-2"
                        >
                           <label className="space-y-1 text-sm">
                              <span>{t('typeLabel')}</span>
                              <Select
                                 dir="rtl"
                                 value={draft.type}
                                 onValueChange={(value) => {
                                    setDraft({
                                       ...draft,
                                       type: value as Draft['type'],
                                    })
                                 }}
                              >
                                 <SelectTrigger
                                    aria-label={t('typeLabel')}
                                    className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                                 >
                                    <SelectValue />
                                 </SelectTrigger>
                                 <SelectContent>
                                    <SelectItem value="FlatRate">
                                       {t('typeFlatRate')}
                                    </SelectItem>
                                    <SelectItem value="Free">
                                       {t('typeFree')}
                                    </SelectItem>
                                    <SelectItem value="FreeAbove">
                                       {t('typeFreeAbove')}
                                    </SelectItem>
                                 </SelectContent>
                              </Select>
                           </label>
                           <label className="space-y-1 text-sm">
                              <span>{t('amountLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 type="number"
                                 min="0"
                                 step="1"
                                 value={draft.amount}
                                 disabled={draft.type === FREE}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       amount: event.target.value,
                                    })
                                 }}
                              />
                           </label>
                           {draft.type === FREE_ABOVE && (
                              <label className="space-y-1 text-sm">
                                 <span>{t('freeAboveLabel')}</span>
                                 <ControlInput
                                    className={inputClass}
                                    type="number"
                                    min="0"
                                    step="1"
                                    required
                                    value={draft.freeAbove}
                                    onChange={(event) => {
                                       setDraft({
                                          ...draft,
                                          freeAbove: event.target.value,
                                       })
                                    }}
                                 />
                              </label>
                           )}
                           <label className="space-y-1 text-sm">
                              <span>{t('sortOrderLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 type="number"
                                 min="0"
                                 step="1"
                                 value={draft.sortOrder}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       sortOrder: event.target.value,
                                    })
                                 }}
                              />
                           </label>
                        </div>
                     ),
                  },
                  {
                     id: 'coverage',
                     label: wizardT('coverage'),
                     content: (
                        <CoveragePicker
                           key="coverage"
                           provinceIds={draft.allowedProvinceIds}
                           cityIds={draft.allowedCityIds}
                           legacyCities={draft.legacyAllowedCities}
                           onChange={(next) => {
                              setDraft({
                                 ...draft,
                                 allowedProvinceIds: next.provinceIds,
                                 allowedCityIds: next.cityIds,
                                 legacyAllowedCities: next.legacyCities,
                              })
                           }}
                        />
                     ),
                  },
                  {
                     id: 'review',
                     label: wizardT('review'),
                     content: (
                        <div key="review" className="grid grid-cols-1 gap-4">
                           <p className="text-sm text-muted-foreground">
                              {wizardT('checkBeforeSave')}
                           </p>
                           <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {reviewRows.map(([label, value]) => (
                                 <div
                                    key={label}
                                    className="rounded-2xl bg-muted/50 p-4"
                                 >
                                    <dt className="text-xs text-muted-foreground">
                                       {label}
                                    </dt>
                                    <dd className="mt-1 break-words text-sm font-medium">
                                       {value}
                                    </dd>
                                 </div>
                              ))}
                           </dl>
                        </div>
                     ),
                  },
               ]}
            />
            <div>
               <Link
                  href="/admin/shipping"
                  className="inline-block rounded-lg border px-5 py-2 text-sm"
               >
                  {commonT(CANCEL)}
               </Link>
            </div>
         </form>
      </main>
   )
}
