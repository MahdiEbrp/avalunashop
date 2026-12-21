'use client'

import { AdminNote } from '@/components/admin/shared/note'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import messages from '@/message/fa.json'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_GATEWAYS = 'adminGateways' as const
const COMMON = 'common' as const
const ERR_SAVE_FAILED = 'errSaveFailed' as const
const ERR_INVALID = 'errInvalid' as const
const ERR_NOT_FOUND = 'errNotFound' as const
const ERR_TITLE_EXISTS = 'errTitleExists' as const
const ERR_CREDENTIALS_REQUIRED = 'errCredentialsRequired' as const
const ERR_PENDING_TRANSACTIONS = 'errPendingTransactions' as const
const SAVING = 'saving' as const
const SAVE_CHANGES = 'saveChanges' as const
const ADD_GATEWAY = 'addGateway' as const
const API_ADMIN_PAYMENT_PROVIDERS = '/api/admin/payment-providers' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const PAYMENT_PROVIDER_SAVE_FAILED_2 = 'PAYMENT_PROVIDER_SAVE_FAILED' as const
const ADMIN_GATEWAYS_2 = '/admin/gateways' as const
const CANCEL = 'cancel' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_gateways_components_gateway_form' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface Draft {
   title: string
   description: string
   websiteUrl: string
   sandbox: boolean
   isActive: boolean
}

interface SubmitEvent {
   preventDefault: () => void
}

const gatewayStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_GATEWAYS,
})
const commonStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})

const MESSAGES: Record<string, string> = {
   PAYMENT_PROVIDER_SAVE_FAILED: gatewayStaticT(ERR_SAVE_FAILED),
   INVALID_PAYMENT_PROVIDER: gatewayStaticT(ERR_INVALID),
   PAYMENT_PROVIDER_NOT_FOUND: gatewayStaticT(ERR_NOT_FOUND),
   PAYMENT_PROVIDER_TITLE_EXISTS: gatewayStaticT(ERR_TITLE_EXISTS),
   GATEWAY_CREDENTIALS_REQUIRED_OR_ENCRYPTION_KEY_INVALID: gatewayStaticT(
      ERR_CREDENTIALS_REQUIRED
   ),
   GATEWAY_HAS_PENDING_TRANSACTIONS: gatewayStaticT(ERR_PENDING_TRANSACTIONS),
}

const messageFor = (code: string, fallback: string) =>
   MESSAGES[code] ?? fallback

function submitLabel(saving: boolean, editingId: string) {
   if (saving) return gatewayStaticT(SAVING)
   return editingId ? commonStaticT(SAVE_CHANGES) : gatewayStaticT(ADD_GATEWAY)
}

const emptyDraft: Draft = {
   title: '',
   description: '',
   websiteUrl: '',
   sandbox: true,
   isActive: false,
}

const inputClass =
   'w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary'

export interface GatewayFormData {
   id: string
   title: string
   description: string | null
   websiteUrl: string | null
   isActive: boolean
   sandbox: boolean
   credentialsConfigured: boolean
}

export function GatewayForm({
   initialData,
}: Readonly<{ initialData?: GatewayFormData }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminGateways)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const editingId = initialData?.id ?? ''
   const [draft, setDraft] = useState<Draft>(
      initialData
         ? {
              title: initialData.title,
              description: initialData.description ?? '',
              websiteUrl: initialData.websiteUrl ?? '',
              sandbox: initialData.sandbox,
              isActive: initialData.isActive,
           }
         : emptyDraft
   )
   /* The key is never sent back by the API, so it starts empty on purpose and
     an empty value means "keep the stored one". */
   const [merchantKey, setMerchantKey] = useState('')
   const [saving, setSaving] = useState(false)
   const [message, setMessage] = useState('')

   async function save(event: SubmitEvent) {
      event.preventDefault()
      setSaving(true)
      setMessage('')

      const payload = {
         title: draft.title.trim(),
         description: draft.description.trim() || null,
         websiteUrl: draft.websiteUrl.trim() || null,
         sandbox: draft.sandbox,
         isActive: draft.isActive,
         ...(merchantKey.trim() ? { merchantKey: merchantKey.trim() } : {}),
      }

      try {
         const formatApiAdminPaymentProvidersLine148 = () => {
            const formatted =
               `/api/admin/payment-providers/${editingId}` as const
            return formatted
         }
         const response = await fetch(
            editingId
               ? formatApiAdminPaymentProvidersLine148()
               : API_ADMIN_PAYMENT_PROVIDERS,
            {
               method: editingId ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify(payload),
            }
         )
         const result = await response.json()
         if (!response.ok)
            throw new Error(result.message || PAYMENT_PROVIDER_SAVE_FAILED_2)
         toast.success(t('savedSuccess'))
         router.push(ADMIN_GATEWAYS_2)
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
            title={editingId ? t('editGateway') : t('addGateway')}
            backHref="/admin/gateways"
            backLabel={t('title')}
         />
         <AdminNote>{t('tabapayOnlyNotice')}</AdminNote>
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
                  <span>{t('displayTitleLabel')}</span>
                  <ControlInput
                     className={inputClass}
                     required
                     minLength={2}
                     maxLength={80}
                     value={draft.title}
                     onChange={(event) => {
                        setDraft({ ...draft, title: event.target.value })
                     }}
                  />
               </label>
               <label className="space-y-1 text-sm">
                  <span>{t('websiteLabel')}</span>
                  <ControlInput
                     className={inputClass}
                     type="url"
                     value={draft.websiteUrl}
                     onChange={(event) => {
                        setDraft({ ...draft, websiteUrl: event.target.value })
                     }}
                     placeholder={runtimeT('placeholderLine189')}
                  />
               </label>
               <label className="space-y-1 text-sm sm:col-span-2">
                  <span>{t('descriptionLabel')}</span>
                  <ControlInput
                     className={inputClass}
                     maxLength={500}
                     value={draft.description}
                     onChange={(event) => {
                        setDraft({ ...draft, description: event.target.value })
                     }}
                  />
               </label>
               <label className="block space-y-1 text-sm sm:col-span-2">
                  <span>{t('merchantKeyLabel')}</span>
                  <ControlInput
                     className={inputClass}
                     type="password"
                     autoComplete="new-password"
                     value={merchantKey}
                     onChange={(event) => {
                        setMerchantKey(event.target.value)
                     }}
                     placeholder={
                        initialData?.credentialsConfigured
                           ? t('merchantKeyKeepPlaceholder')
                           : t('merchantKeyEnterPlaceholder')
                     }
                  />
                  <span className="block text-xs text-muted-foreground">
                     {initialData?.credentialsConfigured
                        ? t('keyConfiguredHint')
                        : t('keyNotConfiguredHint')}
                  </span>
               </label>
               <label className="flex items-center gap-3 text-sm">
                  <ControlInput
                     type="checkbox"
                     checked={draft.sandbox}
                     onChange={(event) => {
                        setDraft({ ...draft, sandbox: event.target.checked })
                     }}
                     className="size-4 accent-primary"
                  />
                  {t('sandboxLabel')}
               </label>
               <label className="flex items-center gap-3 text-sm">
                  <ControlInput
                     type="checkbox"
                     checked={draft.isActive}
                     onChange={(event) => {
                        setDraft({ ...draft, isActive: event.target.checked })
                     }}
                     className="size-4 accent-primary"
                  />
                  {t('activeLabel')}
               </label>
               <p className="rounded-lg bg-muted/50 p-3 text-xs leading-6 text-muted-foreground sm:col-span-2">
                  {t('pendingTransactionsNote')}
               </p>
               <div className="flex gap-2 sm:col-span-2">
                  <ButtonBase
                     type="submit"
                     disabled={saving}
                     className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >
                     {submitLabel(saving, editingId)}
                  </ButtonBase>
                  <Link
                     href="/admin/gateways"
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
