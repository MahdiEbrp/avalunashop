'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { ROLE_LABELS, RoleCard } from '@/components/admin/shared/role-card'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import { PASSWORD_MIN_LENGTH } from '@/lib/password-policy'
import {
   SYSTEM_ROLE_IDS,
   canAssignRoles,
   isSensitiveRole,
} from '@/lib/permissions'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'react-hot-toast'

const API_ADMIN_OWNERS = '/api/admin/owners' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const ALREADY_ADMIN_2 = 'ALREADY_ADMIN' as const
const EMAIL_TAKEN_2 = 'EMAIL_TAKEN' as const
const PASSWORD_TOO_SHORT_2 = 'PASSWORD_TOO_SHORT' as const
const ROLE_TOO_HIGH_2 = 'ROLE_TOO_HIGH' as const
const INVITE_DELIVERY_FAILED_2 = 'INVITE_DELIVERY_FAILED' as const
const ADMIN_USERS = '/admin/users' as const
const NAME = 'name' as const
const EMAIL = 'email' as const
const PHONE = 'phone' as const
const PASSWORD = 'password' as const
const ROLE_ID = 'roleId' as const
const CANCEL = 'cancel' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_users_owners_new_invite_form' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * Creating an administrator: name, one way to reach them, a role, and a
 * password the operator types.
 *
 * The password field replaced an invitation-only flow because that flow needed
 * a working mailbox, and a deployment without one could not add an
 * administrator at all. What keeps the change safe is the response: the ten
 * one-time recovery codes are shown here, once, and only their digests reach
 * the database — so the operator who typed the password also holds the way back
 * in if it is forgotten.
 *
 * Clearing the password field is still a supported shape: the account is then
 * created unusable and a 30-minute link is mailed to the address, exactly as
 * before. E-mail or mobile is required either way — `contactSchema` enforces
 * "at least one", and the route answers per-field detail for the form.
 */

interface FormState {
   name: string
   email: string
   phone: string
   roleId: string
   password: string
}

const EMPTY: FormState = {
   name: '',
   email: '',
   phone: '',
   roleId: 'catalog',
   password: '',
}

export function InviteAdminForm({
   actorRoleIds = [],
}: Readonly<{ actorRoleIds?: string[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const [form, setForm] = React.useState<FormState>(EMPTY)
   const [errors, setErrors] = React.useState<
      Partial<Record<keyof FormState, string>>
   >({})
   const [pending, setPending] = React.useState(false)
   const [recoveryCodes, setRecoveryCodes] = React.useState<string[] | null>(
      null
   )

   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const [step, setStep] = React.useState(0)
   const dirty = JSON.stringify(form) !== JSON.stringify(EMPTY)
   useUnsavedChangesGuard(
      dirty && !pending && !recoveryCodes,
      commonT('unsavedChanges')
   )

   /* The same rules `submit` enforces, split per step so the wizard can
      gate «ادامه» instead of only refusing at the very end. */
   const validateIdentity = () => {
      const nextErrors: Partial<Record<keyof FormState, string>> = {}
      if (!form.name.trim()) nextErrors.name = runtimeT('messageLine84')
      if (!form.email.trim() && !form.phone.trim()) {
         nextErrors.email = runtimeT('messageLine86')
      }
      setErrors((current) => ({ ...current, ...nextErrors }))
      return Object.keys(nextErrors).length === 0
   }

   const validateAccess = () => {
      /* Empty keeps the mailed-link shape; a typed password is held to the
         server's minimum here rather than after the review step. */
      if (form.password && form.password.length < PASSWORD_MIN_LENGTH) {
         setErrors((current) => ({
            ...current,
            password: t('passwordTooShort'),
         }))
         return false
      }
      return true
   }

   const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((current) => ({ ...current, [key]: value }))
      setErrors((current) => ({ ...current, [key]: undefined }))
   }

   const submit = async (event: { preventDefault: () => void }) => {
      event.preventDefault()
      if (!validateIdentity()) return

      setPending(true)
      try {
         const response = await fetch(API_ADMIN_OWNERS, {
            method: HTTP_POST_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               name: form.name,
               email: form.email.trim() || undefined,
               phone: form.phone.trim() || undefined,
               roleId: form.roleId,
               password: form.password || undefined,
            }),
         })

         if (!response.ok) {
            const payload = (await response.json().catch(() => ({}))) as {
               message?: string
            }
            switch (payload.message) {
               case ALREADY_ADMIN_2: {
                  setErrors({ email: runtimeT('emailLine113') })
                  setStep(0)
                  break
               }
               case EMAIL_TAKEN_2: {
                  setErrors({ email: runtimeT('emailLine117') })
                  setStep(0)
                  break
               }
               case PASSWORD_TOO_SHORT_2: {
                  setErrors({ password: t('passwordTooShort') })
                  setStep(1)
                  break
               }
               case ROLE_TOO_HIGH_2: {
                  toast.error(t('roleTooHigh'))
                  break
               }
               case INVITE_DELIVERY_FAILED_2: {
                  toast.error(t('inviteDeliveryFailed'))
                  break
               }
               default: {
                  toast.error(t('inviteFailed'))
               }
            }
            return
         }

         const created = (await response.json()) as {
            id: string
            recoveryCodes?: string[]
         }

         /* The codes exist in this response and nowhere else — the operator
            leaves with them or re-creates the account. */
         if (created.recoveryCodes?.length) {
            setRecoveryCodes(created.recoveryCodes)
            return
         }

         toast.success(t('inviteSent'))
         const formatAdminUsersOwnersLine175 = () => {
            const formatted = `/admin/users/owners/${created.id}` as const
            return formatted
         }
         router.push(formatAdminUsersOwnersLine175())
      } catch {
         toast.error(t('inviteFailed'))
      } finally {
         setPending(false)
      }
   }

   if (recoveryCodes) {
      return (
         <div className="space-y-4">
            <div>
               <h2 className="text-sm font-semibold">
                  {t('recoveryCodesTitle')}
               </h2>
               <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('recoveryCodesHint')}
               </p>
            </div>
            <ul
               className="grid grid-cols-1 gap-2 font-mono text-sm break-all min-[420px]:grid-cols-2"
               dir="ltr"
            >
               {recoveryCodes.map((code) => (
                  <li
                     key={code}
                     className="rounded-md bg-secondary/60 px-2 py-1"
                  >
                     {code}
                  </li>
               ))}
            </ul>
            <div className="flex justify-end border-t pt-3">
               <Button
                  type="button"
                  onClick={() => {
                     router.push(ADMIN_USERS)
                  }}
               >
                  {t('recoveryCodesDone')}
               </Button>
            </div>
         </div>
      )
   }

   const identityFields = (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
         <div className="space-y-1 text-sm">
            <label className="block space-y-1">
               <span>
                  {t('fullNameLabel')}
                  <span className="text-destructive">
                     {runtimeT('textLine202')}
                  </span>
               </span>
               <Input
                  value={form.name}
                  aria-invalid={Boolean(errors.name)}
                  onChange={(event) => {
                     set(NAME, event.target.value)
                  }}
               />
            </label>
            {errors.name ? (
               <span className="block text-xs text-destructive">
                  {errors.name}
               </span>
            ) : null}
         </div>

         <div className="space-y-1 text-sm">
            <label className="block space-y-1">
               <span>{t('colEmail')}</span>
               <Input
                  type="email"
                  value={form.email}
                  aria-invalid={Boolean(errors.email)}
                  onChange={(event) => {
                     set(EMAIL, event.target.value)
                  }}
               />
            </label>
            {errors.email ? (
               <span className="block text-xs text-destructive">
                  {errors.email}
               </span>
            ) : null}
         </div>

         <div className="space-y-1 text-sm">
            <label className="block space-y-1">
               <span>{t('colPhone')}</span>
               {/* No per-field error: the form's own rule is "one of the
                  two", which it reports under the email field, and the
                  route's own refusal for a bad number arrives as the
                  generic toast. */}
               <Input
                  dir="ltr"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(event) => {
                     set(PHONE, event.target.value)
                  }}
               />
            </label>
         </div>
      </div>
   )

   const accessFields = (
      <div className="grid grid-cols-1 gap-4">
         <fieldset className="space-y-2">
            <legend className="text-sm">{t('roleLabel')}</legend>
            {actorRoleIds.includes('seller') ? (
               <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
                  {t('accessSellerHint')}
               </p>
            ) : null}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
               {SYSTEM_ROLE_IDS.map((roleId) => {
                  const locked = !canAssignRoles(actorRoleIds, [roleId])
                  let lockReason: string | undefined
                  if (locked && isSensitiveRole(roleId)) {
                     lockReason = t('accessSensitiveLocked')
                  } else if (locked) {
                     lockReason = t('accessRankTooHigh')
                  }
                  return (
                     <RoleCard
                        key={roleId}
                        roleId={roleId}
                        selected={form.roleId === roleId}
                        locked={locked}
                        lockReason={lockReason}
                        onSelect={() => {
                           set(ROLE_ID, roleId)
                        }}
                     />
                  )
               })}
            </div>
         </fieldset>

         <div className="space-y-1 text-sm">
            <label className="block space-y-1">
               <span>{t('passwordLabel')}</span>
               <Input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={form.password}
                  aria-invalid={Boolean(errors.password)}
                  onChange={(event) => {
                     set(PASSWORD, event.target.value)
                  }}
               />
            </label>
            {errors.password ? (
               <span className="block text-xs text-destructive">
                  {errors.password}
               </span>
            ) : null}
         </div>

         <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
            {t('createAdminPasswordHint')}
         </p>
      </div>
   )

   const review = (
      <div className="grid grid-cols-1 gap-4">
         <p className="text-sm text-muted-foreground">
            {wizardT('checkBeforeSave')}
         </p>
         <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-muted/50 p-4 text-sm sm:grid-cols-2">
            <div>
               <dt className="text-muted-foreground">{t('fullNameLabel')}</dt>
               <dd className="font-medium">{form.name}</dd>
            </div>
            <div>
               <dt className="text-muted-foreground">{t('colEmail')}</dt>
               <dd className="font-medium" dir="ltr">
                  {form.email.trim() || wizardT('notSet')}
               </dd>
            </div>
            <div>
               <dt className="text-muted-foreground">{t('colPhone')}</dt>
               <dd className="font-medium" dir="ltr">
                  {form.phone.trim() || wizardT('notSet')}
               </dd>
            </div>
            <div>
               <dt className="text-muted-foreground">{t('roleLabel')}</dt>
               <dd className="font-medium">
                  {t(
                     ROLE_LABELS[form.roleId as keyof typeof ROLE_LABELS] ??
                        'role_catalog'
                  )}
               </dd>
            </div>
         </dl>
         <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
            {t('createAdminPasswordHint')}
         </p>
      </div>
   )

   return (
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
         <AdminWizard
            stepIndex={step}
            onStepChange={setStep}
            loading={pending}
            submitLabel={pending ? t('sending') : t('sendInvite')}
            steps={[
               {
                  id: 'identity',
                  label: wizardT('identity'),
                  validate: validateIdentity,
                  hasError: Boolean(errors.name || errors.email),
                  content: identityFields,
               },
               {
                  id: 'access',
                  label: wizardT('access'),
                  validate: validateAccess,
                  hasError: Boolean(errors.password),
                  content: accessFields,
               },
               {
                  id: 'review',
                  label: wizardT('review'),
                  content: review,
               },
            ]}
         />
         {/* Cancel stays outside the steps: leaving must not require
            walking to the review step first. */}
         <div className="flex justify-end border-t pt-3">
            <Button
               type="button"
               variant="ghost"
               onClick={() => {
                  router.push(ADMIN_USERS)
               }}
            >
               {commonT(CANCEL)}
            </Button>
         </div>
      </form>
   )
}
