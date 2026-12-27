'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import type { InvoiceSeller } from '@/lib/invoice'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { CheckCircle2, XCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

const API = '/api/admin/settings/invoice' as const
const JSON_CONTENT_TYPE = 'application/json' as const

/* Borderless token field, the house style: a muted surface that deepens on
   focus instead of a border or a focus ring. */
const FIELD =
   'h-11 w-full min-w-0 rounded-xl border-0 bg-muted px-3 text-sm shadow-none focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0'
const LTR_FIELD = `${FIELD} text-left`
const AREA_FIELD =
   'w-full min-w-0 rounded-xl border-0 bg-muted px-3 py-2.5 text-sm shadow-none focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0'

const EMPTY: InvoiceSeller = {
   name: '',
   economicCode: '',
   nationalId: '',
   registrationNumber: '',
   address: '',
   postalCode: '',
   phone: '',
}

const digitsOnly = (value: string) =>
   value.replaceAll(/[۰-۹٠-٩]/g, (digit) =>
      String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(digit) % 10)
   )

/** Client-side shape check only; the API validates for real. */
type SellerProblem = 'digits' | 'postal' | 'phone'

function sellerProblem(seller: InvoiceSeller): SellerProblem | null {
   const codes = [
      seller.economicCode,
      seller.nationalId,
      seller.registrationNumber,
   ]
   if (
      codes.some(
         (code) => code.trim() && !/^\d+$/.test(digitsOnly(code.trim()))
      )
   )
      return 'digits'
   const postal = digitsOnly(seller.postalCode.trim())
   if (postal && !/^\d{10}$/.test(postal)) return 'postal'
   const phone = digitsOnly(seller.phone.trim()).replaceAll(/[\s-]/g, '')
   if (phone && !/^\+?\d{8,15}$/.test(phone)) return 'phone'
   return null
}

export function InvoiceSellerForm() {
   const t = useTranslations(MESSAGE_NAMESPACE.invoice)
   const settingsT = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const [ready, setReady] = useState(false)
   const [seller, setSeller] = useState<InvoiceSeller>(EMPTY)
   const [saved, setSaved] = useState('')
   const [saving, setSaving] = useState(false)
   const [notice, setNotice] = useState('')
   const [failed, setFailed] = useState(false)

   useEffect(() => {
      const controller = new AbortController()
      fetch(API, { signal: controller.signal })
         .then(async (response) => {
            if (!response.ok) throw new Error('load')
            const view = (await response.json()) as { seller: InvoiceSeller }
            setSeller({ ...EMPTY, ...view.seller })
            setSaved(JSON.stringify({ ...EMPTY, ...view.seller }))
            setReady(true)
         })
         .catch(() => {
            if (!controller.signal.aborted) {
               setNotice(t('loadFailed'))
               setFailed(true)
            }
         })
      return () => {
         controller.abort()
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` is stable per locale; the load runs once.
   }, [])

   const dirty = ready && JSON.stringify(seller) !== saved
   useUnsavedChangesGuard(dirty, settingsT('leaveWithoutSavingConfirm'))

   const problem = sellerProblem(seller)
   const problemMessages = {
      digits: t('errDigitsOnly'),
      postal: t('errPostalCode'),
      phone: t('errPhone'),
   } as const
   const problemText = problem ? problemMessages[problem] : null

   const set = (key: keyof InvoiceSeller) => (value: string) => {
      setSeller((previous) => ({ ...previous, [key]: value }))
   }

   async function save() {
      setSaving(true)
      setNotice('')
      try {
         const response = await fetch(API, {
            method: 'PUT',
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify(seller),
         })
         if (!response.ok) throw new Error('save')
         const view = (await response.json()) as { seller: InvoiceSeller }
         setSeller({ ...EMPTY, ...view.seller })
         setSaved(JSON.stringify({ ...EMPTY, ...view.seller }))
         setNotice(t('saved'))
         setFailed(false)
      } catch {
         setNotice(t('saveFailed'))
         setFailed(true)
      } finally {
         setSaving(false)
      }
   }

   const field = (
      key: keyof InvoiceSeller,
      label: string,
      placeholder: string,
      options: {
         ltr?: boolean
         hint?: string
         inputMode?: 'numeric' | 'tel'
      } = {}
   ) => (
      <label className="grid grid-cols-1 gap-2 text-sm font-medium">
         {label}
         <ControlInput
            dir={options.ltr ? 'ltr' : undefined}
            className={options.ltr ? LTR_FIELD : FIELD}
            inputMode={options.inputMode}
            autoComplete="off"
            placeholder={placeholder}
            disabled={!ready}
            value={seller[key]}
            onChange={(event) => {
               set(key)(event.target.value)
            }}
         />
         {options.hint ? (
            <span className="text-xs font-normal text-muted-foreground">
               {options.hint}
            </span>
         ) : null}
      </label>
   )

   const reviewRow = (label: string, value: string) => (
      <div className="flex min-w-0 items-baseline justify-between gap-3 py-1.5 text-sm">
         <dt className="shrink-0 text-muted-foreground">{label}</dt>
         <dd className="min-w-0 break-words text-end font-semibold">
            {value.trim() || t('emptyValue')}
         </dd>
      </div>
   )

   return (
      <form
         onSubmit={(event) => {
            event.preventDefault()
            void save()
         }}
      >
         <AdminWizard
            editMode
            submitLabel={saving ? t('saving') : t('save')}
            loading={saving}
            submitDisabled={!ready || !dirty || problem !== null}
            steps={[
               {
                  id: 'legal',
                  label: t('stepLegal'),
                  hasError: problem === 'digits',
                  validationMessage: t('errDigitsOnly'),
                  validate: () => problem !== 'digits',
                  content: (
                     <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                           {field(
                              'name',
                              t('fieldName'),
                              t('fieldNamePlaceholder'),
                              {
                                 hint: t('fieldNameHint'),
                              }
                           )}
                        </div>
                        {field(
                           'economicCode',
                           t('fieldEconomicCode'),
                           t('fieldEconomicCodePlaceholder'),
                           { ltr: true, inputMode: 'numeric' }
                        )}
                        {field(
                           'nationalId',
                           t('fieldNationalId'),
                           t('fieldNationalIdPlaceholder'),
                           { ltr: true, inputMode: 'numeric' }
                        )}
                        {field(
                           'registrationNumber',
                           t('fieldRegistrationNumber'),
                           t('fieldRegistrationNumberPlaceholder'),
                           { ltr: true, inputMode: 'numeric' }
                        )}
                     </div>
                  ),
               },
               {
                  id: 'contact',
                  label: t('stepContact'),
                  hasError: problem === 'postal' || problem === 'phone',
                  validationMessage: problemText ?? undefined,
                  validate: () => problem === null,
                  content: (
                     <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <label className="grid grid-cols-1 gap-2 text-sm font-medium sm:col-span-2">
                           {t('fieldAddress')}
                           <ControlTextarea
                              className={AREA_FIELD}
                              rows={3}
                              placeholder={t('fieldAddressPlaceholder')}
                              disabled={!ready}
                              value={seller.address}
                              onChange={(event) => {
                                 set('address')(event.target.value)
                              }}
                           />
                        </label>
                        {field(
                           'postalCode',
                           t('fieldPostalCode'),
                           t('fieldPostalCodePlaceholder'),
                           { ltr: true, inputMode: 'numeric' }
                        )}
                        {field(
                           'phone',
                           t('fieldPhone'),
                           t('fieldPhonePlaceholder'),
                           {
                              ltr: true,
                              inputMode: 'tel',
                           }
                        )}
                     </div>
                  ),
               },
               {
                  id: 'review',
                  label: t('stepReview'),
                  content: (
                     <div className="grid grid-cols-1 gap-4">
                        <div className="min-w-0">
                           <h3 className="font-bold">{t('reviewTitle')}</h3>
                           <p className="text-sm text-muted-foreground">
                              {t('reviewHint')}
                           </p>
                        </div>
                        <dl className="min-w-0 rounded-2xl bg-muted px-4 py-2">
                           {reviewRow(t('fieldName'), seller.name)}
                           {reviewRow(
                              t('fieldEconomicCode'),
                              seller.economicCode
                           )}
                           {reviewRow(t('fieldNationalId'), seller.nationalId)}
                           {reviewRow(
                              t('fieldRegistrationNumber'),
                              seller.registrationNumber
                           )}
                           {reviewRow(t('fieldAddress'), seller.address)}
                           {reviewRow(t('fieldPostalCode'), seller.postalCode)}
                           {reviewRow(t('fieldPhone'), seller.phone)}
                        </dl>
                        {problemText ? (
                           <p
                              role="alert"
                              className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
                           >
                              {problemText}
                           </p>
                        ) : null}
                        {notice ? (
                           <p
                              role="status"
                              className={
                                 failed
                                    ? 'flex min-w-0 items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive'
                                    : 'flex min-w-0 items-start gap-2 rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-secondary-foreground'
                              }
                           >
                              {failed ? (
                                 <XCircle
                                    className="mt-0.5 size-4 shrink-0"
                                    aria-hidden
                                 />
                              ) : (
                                 <CheckCircle2
                                    className="mt-0.5 size-4 shrink-0"
                                    aria-hidden
                                 />
                              )}
                              <span className="min-w-0">{notice}</span>
                           </p>
                        ) : null}
                     </div>
                  ),
               },
            ]}
         />
      </form>
   )
}
