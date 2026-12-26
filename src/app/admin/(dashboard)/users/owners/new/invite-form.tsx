'use client'

import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { ButtonBase } from '@/components/ui/button-base'
import {
   SYSTEM_ROLE_IDS,
   canAssignRoles,
   isSensitiveRole,
} from '@/lib/permissions'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { LockIcon } from 'lucide-react'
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
/* Typed as a literal map rather than a `Record<string, string>` so `next-intl`
   can check the keys at compile time — a bare string index turns every typo
   into a runtime miss that renders the key itself. */
const ROLE_LABELS = {
   owner: 'role_owner',
   admin: 'role_admin',
   seller: 'role_seller',
   sales: 'role_sales',
   catalog: 'role_catalog',
   warehouse: 'role_warehouse',
   support: 'role_support',
} as const

/* The options come from `SYSTEM_ROLE_IDS`, which is exactly the keys of
   `ROLE_LABELS` — so the lookup is total by construction and a fallback would
   be a branch no value can reach. */
type SystemRole = keyof typeof ROLE_LABELS

const roleLabelKey = (roleId: string) => ROLE_LABELS[roleId as SystemRole]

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

   const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((current) => ({ ...current, [key]: value }))
      setErrors((current) => ({ ...current, [key]: undefined }))
   }

   const submit = async (event: { preventDefault: () => void }) => {
      event.preventDefault()
      const nextErrors: Partial<Record<keyof FormState, string>> = {}
      if (!form.name.trim()) nextErrors.name = runtimeT('messageLine84')
      if (!form.email.trim() && !form.phone.trim()) {
         nextErrors.email = runtimeT('messageLine86')
      }
      if (Object.keys(nextErrors).length > 0) {
         setErrors(nextErrors)
         return
      }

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
                  break
               }
               case EMAIL_TAKEN_2: {
                  setErrors({ email: runtimeT('emailLine117') })
                  break
               }
               case PASSWORD_TOO_SHORT_2: {
                  setErrors({ password: t('passwordTooShort') })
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
            <ul className="grid grid-cols-2 gap-2 font-mono text-sm" dir="ltr">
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

   return (
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
         <div className="grid gap-3 sm:grid-cols-2">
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

            <fieldset className="space-y-2 sm:col-span-2">
               <legend className="text-sm">{t('roleLabel')}</legend>
               {actorRoleIds.includes('seller') ? (
                  <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
                     {t('accessSellerHint')}
                  </p>
               ) : null}
               <div className="grid gap-2 sm:grid-cols-2">
                  {SYSTEM_ROLE_IDS.map((roleId) => {
                     const locked = !canAssignRoles(actorRoleIds, [roleId])
                     const selected = form.roleId === roleId
                     return (
                        <ButtonBase
                           key={roleId}
                           type="button"
                           disabled={locked}
                           aria-pressed={selected}
                           onClick={() => {
                              set(ROLE_ID, roleId)
                           }}
                           className={cn(
                              'rounded-xl bg-muted/50 p-3 text-start transition-colors',
                              selected && 'bg-accent',
                              locked && 'cursor-not-allowed opacity-60'
                           )}
                        >
                           <span className="flex items-center gap-1.5 text-sm font-medium">
                              {t(roleLabelKey(roleId))}
                              {locked && isSensitiveRole(roleId) ? (
                                 <LockIcon className="size-3.5" aria-hidden />
                              ) : null}
                           </span>
                           {locked && isSensitiveRole(roleId) ? (
                              <span className="mt-0.5 block text-xs text-muted-foreground">
                                 {t('accessSensitiveLocked')}
                              </span>
                           ) : null}
                        </ButtonBase>
                     )
                  })}
               </div>
            </fieldset>
         </div>

         <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
            {t('createAdminPasswordHint')}
         </p>

         <div className="flex justify-end gap-2 border-t pt-3">
            <Button
               type="button"
               variant="ghost"
               onClick={() => {
                  router.push(ADMIN_USERS)
               }}
            >
               {commonT(CANCEL)}
            </Button>
            <Button type="submit" disabled={pending}>
               {pending ? t('sending') : t('sendInvite')}
            </Button>
         </div>
      </form>
   )
}
