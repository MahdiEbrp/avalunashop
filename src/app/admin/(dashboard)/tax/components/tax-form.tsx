'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { AdminNote } from '@/components/admin/shared/note'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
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

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_TAX = 'adminTax' as const
const COMMON = 'common' as const
const ERR_SAVE_FAILED = 'errSaveFailed' as const
const ERR_INVALID = 'errInvalid' as const
const ERR_NOT_FOUND = 'errNotFound' as const
const SAVING = 'saving' as const
const SAVE_CHANGES = 'saveChanges' as const
const ADD_RATE = 'addRate' as const
const PERCENT_SCALE = 100
const LIMIT_10000 = 10_000
const API_ADMIN_TAX_RATES = '/api/admin/tax-rates' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const TAX_RATE_SAVE_FAILED_2 = 'TAX_RATE_SAVE_FAILED' as const
const ADMIN_TAX_2 = '/admin/tax' as const
const CANCEL = 'cancel' as const

interface Draft {
   title: string
   rate: string
   priority: string
   appliesToShipping: boolean
}

interface SubmitEvent {
   preventDefault: () => void
}

const taxStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_TAX,
})
const commonStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})

const MESSAGES: Record<string, string> = {
   TAX_RATE_SAVE_FAILED: taxStaticT(ERR_SAVE_FAILED),
   INVALID_TAX_RATE: taxStaticT(ERR_INVALID),
   TAX_RATE_NOT_FOUND: taxStaticT(ERR_NOT_FOUND),
}

const messageFor = (code: string, fallback: string) =>
   MESSAGES[code] ?? fallback

function submitLabel(saving: boolean, editingId: string) {
   if (saving) return taxStaticT(SAVING)
   return editingId ? commonStaticT(SAVE_CHANGES) : taxStaticT(ADD_RATE)
}

const emptyDraft: Draft = {
   title: '',
   rate: '',
   priority: '0',
   appliesToShipping: true,
}

const inputClass =
   'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export interface TaxFormData {
   id: string
   title: string
   rate: number
   appliesToShipping: boolean
   priority: number
}

export function TaxForm({
   initialData,
}: Readonly<{ initialData?: TaxFormData }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTax)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const editingId = initialData?.id ?? ''
   const [draft, setDraft] = useState<Draft>(
      initialData
         ? {
              title: initialData.title,
              /* The API stores a fraction; the form edits a percentage, so
                 `0.09` shows as `9`. Rounded because `0.07 * 100` is
                 `7.000000000000001` in binary floating point, which a number
                 input renders verbatim. */
              rate: String(
                 Math.round(initialData.rate * PERCENT_SCALE * PERCENT_SCALE) /
                    PERCENT_SCALE
              ),
              priority: String(initialData.priority),
              appliesToShipping: initialData.appliesToShipping,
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

   const basicValid =
      draft.title.trim().length >= 2 && draft.title.trim().length <= 80
   const rateValue = Number(draft.rate)
   const pricingValid =
      draft.rate.trim() !== '' &&
      Number.isFinite(rateValue) &&
      rateValue >= 0 &&
      rateValue <= PERCENT_SCALE &&
      (draft.priority.trim() === '' ||
         (Number.isInteger(Number(draft.priority)) &&
            Number(draft.priority) >= 0))

   const validateStep = (id: string, valid: boolean) => {
      setAttempted((previous) => new Set(previous).add(id))
      setMessage(valid ? '' : t('errInvalid'))
      return valid
   }

   async function save(event: SubmitEvent) {
      event.preventDefault()
      /* Only the review step is mounted at submit time, so the native
         required/min/max checks of earlier steps no longer run; re-check
         every step here instead of sending an invalid payload. */
      if (!basicValid || !pricingValid) {
         setAttempted(new Set(['basic', 'pricing']))
         setMessage(t('errInvalid'))
         return
      }
      setSaving(true)
      setMessage('')

      const payload = {
         title: draft.title.trim(),
         rate: Math.round(Number(draft.rate) * PERCENT_SCALE) / LIMIT_10000,
         priority: Number(draft.priority || 0),
         appliesToShipping: draft.appliesToShipping,
         ...(editingId ? {} : { isActive: true }),
      }

      try {
         const formatApiAdminTaxRatesEditingId = () => {
            const formatted = `/api/admin/tax-rates/${editingId}` as const
            return formatted
         }
         const response = await fetch(
            editingId ? formatApiAdminTaxRatesEditingId() : API_ADMIN_TAX_RATES,
            {
               method: editingId ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify(payload),
            }
         )
         const result = await response.json()
         if (!response.ok)
            throw new Error(result.message || TAX_RATE_SAVE_FAILED_2)
         toast.success(t('savedSuccess'))
         router.push(ADMIN_TAX_2)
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

   const reviewRows: [string, string][] = [
      [t('displayTitleLabel'), draft.title.trim()],
      [
         t('rateLabel'),
         t('percent', { value: nf.format(Number(draft.rate || 0)) }),
      ],
      [t('priorityLabel'), nf.format(Number(draft.priority || 0))],
      [
         t('columnShipping'),
         draft.appliesToShipping
            ? t('shippingIncluded')
            : t('shippingExcluded'),
      ],
   ]

   return (
      <main className="space-y-4 py-5 sm:py-6" dir="rtl">
         <AdminPageHeader
            title={editingId ? t('editRate') : t('addRate')}
            backHref="/admin/tax"
            backLabel={t('title')}
         />
         <AdminNote>{t('multiRateNotice')}</AdminNote>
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
                           <label className="space-y-1 text-sm sm:col-span-2">
                              <span>{t('displayTitleLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 required
                                 minLength={2}
                                 maxLength={80}
                                 value={draft.title}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       title: event.target.value,
                                    })
                                 }}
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
                              <span>{t('rateLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 type="number"
                                 min="0"
                                 max="100"
                                 step="0.01"
                                 required
                                 value={draft.rate}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       rate: event.target.value,
                                    })
                                 }}
                              />
                           </label>
                           <label className="space-y-1 text-sm">
                              <span>{t('priorityLabel')}</span>
                              <ControlInput
                                 className={inputClass}
                                 type="number"
                                 min="0"
                                 step="1"
                                 value={draft.priority}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       priority: event.target.value,
                                    })
                                 }}
                              />
                           </label>
                           <label className="flex items-center gap-3 text-sm sm:col-span-2">
                              <ControlInput
                                 type="checkbox"
                                 checked={draft.appliesToShipping}
                                 onChange={(event) => {
                                    setDraft({
                                       ...draft,
                                       appliesToShipping: event.target.checked,
                                    })
                                 }}
                                 className="size-4 accent-primary"
                              />
                              {t('appliesToShippingLabel')}
                           </label>
                        </div>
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
                  href="/admin/tax"
                  className="inline-block rounded-lg border px-5 py-2 text-sm"
               >
                  {commonT(CANCEL)}
               </Link>
            </div>
         </form>
      </main>
   )
}
