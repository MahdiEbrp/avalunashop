'use client'

import { AdminNote } from '@/components/admin/shared/note'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { SelectField } from '@/components/ui/select-field'
import { cities, provinces } from '@/lib/geography'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { parseAllowedCities } from '@/lib/shipping'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import messages from '@/message/fa.json'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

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
const VALUE_ = ', ' as const
const FREE_ABOVE = 'FreeAbove' as const
const API_ADMIN_SHIPPING_METHODS = '/api/admin/shipping-methods' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const SHIPPING_METHOD_SAVE_FAILED_2 = 'SHIPPING_METHOD_SAVE_FAILED' as const
const ADMIN_SHIPPING_2 = '/admin/shipping' as const
const FREE = 'Free' as const
const CANCEL = 'cancel' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_shipping_components_shipping_form' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface Draft {
   code: string
   title: string
   description: string
   type: 'FlatRate' | 'Free' | 'FreeAbove'
   amount: string
   freeAbove: string
   sortOrder: string
   allowedCities: string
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
   allowedCities: '',
   allowedProvinceIds: [],
   allowedCityIds: [],
}

const inputClass =
   'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary'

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
              allowedCities: initialData.allowedCities.join(VALUE_),
              allowedProvinceIds: initialData.allowedProvinceIds ?? [],
              allowedCityIds: initialData.allowedCityIds ?? [],
           }
         : emptyDraft
   )
   const [saving, setSaving] = useState(false)
   const [message, setMessage] = useState('')

   async function save(event: SubmitEvent) {
      event.preventDefault()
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
         allowedCities: parseAllowedCities(draft.allowedCities),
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
         <section className="scroll-mt-6 rounded-xl border border-border bg-card p-5">
            <form
               onSubmit={(event) => {
                  void save(event)
               }}
               className="grid gap-4 sm:grid-cols-2"
            >
               <label className="space-y-1 text-sm">
                  <span>{t('codeLabel')}</span>
                  <ControlInput
                     className={inputClass}
                     required
                     pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                     value={draft.code}
                     onChange={(event) => {
                        setDraft({ ...draft, code: event.target.value })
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
                        setDraft({ ...draft, title: event.target.value })
                     }}
                  />
               </label>
               <label className="space-y-1 text-sm">
                  <span>{t('typeLabel')}</span>
                  <SelectField
                     className={inputClass}
                     value={draft.type}
                     onChange={(event) => {
                        setDraft({
                           ...draft,
                           type: event.target.value as Draft['type'],
                        })
                     }}
                  >
                     <option value="FlatRate">{t('typeFlatRate')}</option>
                     <option value="Free">{t('typeFree')}</option>
                     <option value="FreeAbove">{t('typeFreeAbove')}</option>
                  </SelectField>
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
                        setDraft({ ...draft, amount: event.target.value })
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
                           setDraft({ ...draft, freeAbove: event.target.value })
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
                        setDraft({ ...draft, sortOrder: event.target.value })
                     }}
                  />
               </label>
               <label className="grid gap-2">
                  {runtimeT('textLine279')}
                  <SelectField
                     multiple
                     className={inputClass}
                     value={draft.allowedProvinceIds}
                     onChange={(event) => {
                        setDraft({
                           ...draft,
                           allowedProvinceIds: Array.from(
                              event.target.selectedOptions,
                              (option) => option.value
                           ),
                        })
                     }}
                  >
                     {provinces.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                           {entry.name}
                        </option>
                     ))}
                  </SelectField>
               </label>
               <label className="grid gap-2">
                  {runtimeT('textLine302')}
                  <SelectField
                     multiple
                     className={inputClass}
                     value={draft.allowedCityIds}
                     onChange={(event) => {
                        setDraft({
                           ...draft,
                           allowedCityIds: Array.from(
                              event.target.selectedOptions,
                              (option) => option.value
                           ),
                        })
                     }}
                  >
                     {cities.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                           {
                              provinces.find((p) => p.id === entry.provinceId)
                                 ?.name
                           }{' '}
                           {runtimeT('textLine323')}
                           {entry.name}
                        </option>
                     ))}
                  </SelectField>
               </label>
               <label className="space-y-1 text-sm sm:col-span-2">
                  <span>{t('allowedCitiesLabel')}</span>
                  <ControlInput
                     className={inputClass}
                     value={draft.allowedCities}
                     onChange={(event) => {
                        setDraft({
                           ...draft,
                           allowedCities: event.target.value,
                        })
                     }}
                     placeholder={t('allowedCitiesPlaceholder')}
                  />
               </label>
               <label className="space-y-1 text-sm sm:col-span-2">
                  <span>{t('descriptionLabel')}</span>
                  <ControlInput
                     className={inputClass}
                     value={draft.description}
                     onChange={(event) => {
                        setDraft({ ...draft, description: event.target.value })
                     }}
                     maxLength={500}
                  />
               </label>
               <div className="flex gap-2 sm:col-span-2">
                  <ButtonBase
                     type="submit"
                     disabled={saving}
                     className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >
                     {submitLabel(saving, editingId)}
                  </ButtonBase>
                  <Link
                     href="/admin/shipping"
                     className="rounded-lg border px-5 py-2 text-sm"
                  >
                     {commonT(CANCEL)}
                  </Link>
               </div>
            </form>
         </section>
      </main>
   )
}
