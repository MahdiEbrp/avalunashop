'use client'

import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import { Input } from '@/components/admin/ui/input'
import { contactSchema } from '@/lib/admin/user-contact'
import { validateNewPassword } from '@/lib/password-policy'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { CheckIcon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'react-hot-toast'

const IDENTITY = 'identity' as const
const ADDRESS = 'address' as const
const BG_PRIMARY_TEXT_PRIMARY_FOREGROUND =
   'bg-primary text-primary-foreground' as const
const BORDER_2_BORDER_PRIMARY = 'border-2 border-primary' as const
const BORDER_BORDER_BORDER = 'border border-border' as const
const API_ADMIN_USERS = '/api/admin/users' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const EMAIL_TAKEN_2 = 'EMAIL_TAKEN' as const
const PHONE_TAKEN_2 = 'PHONE_TAKEN' as const
const USERNAME_TAKEN_2 = 'USERNAME_TAKEN' as const
const USERNAME = 'username' as const
const CUSTOMER_PASSWORD = 'customerPassword' as const
const PASSWORD = 'password' as const
const LTR = 'ltr' as const
const TEXT = 'text' as const
const STEP = 'step' as const
const NAME = 'name' as const
const EMAIL = 'email' as const
const PHONE = 'phone' as const
const CITY = 'city' as const
const POSTAL_CODE = 'postalCode' as const
const CONSENT = 'consent' as const
const SUBSCRIBE_EMAIL = 'subscribeEmail' as const
const SUBSCRIBE_PHONE = 'subscribePhone' as const
const ADMIN_USERS = '/admin/users' as const
const CANCEL = 'cancel' as const
const PREVIOUS = 'previous' as const
const NEXT = 'next' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_users_new_wizard' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * Three steps to create a customer.
 *
 * The steps are ordered by how much they cost to redo: identity first (a typo
 * here is the one that has to be fixed in the database later), then the
 * address, then consent. Nothing is submitted until the last step, so a
 * half-finished customer never exists.
 *
 * Validation is incremental per step rather than one schema over the whole
 * form. The contact rule is the shared `contactSchema`, so the "at least one of
 * email or phone" error appears where a form can render it — under the email
 * field — instead of only coming back from the API as a 400.
 */
const STEPS = ['identity', 'address', 'consent'] as const
type Step = (typeof STEPS)[number]

interface FormState {
   name: string
   email: string
   phone: string
   username: string
   customerPassword: string
   address: string
   city: string
   postalCode: string
   subscribeEmail: boolean
   subscribePhone: boolean
}

const EMPTY: FormState = {
   name: '',
   email: '',
   phone: '',
   username: '',
   customerPassword: '',
   address: '',
   city: '',
   postalCode: '',
   subscribeEmail: false,
   subscribePhone: false,
}

type StepErrors = Partial<Record<keyof FormState, string>>

const adminUsersT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: 'adminUsers',
})

function validateIdentity(form: FormState): StepErrors {
   const errors: StepErrors = {}
   if (!form.name.trim()) errors.name = runtimeT('messageLine56')
   const contact = contactSchema.safeParse({
      email: form.email,
      phone: form.phone,
      username: form.username,
   })
   if (!contact.success) {
      for (const issue of contact.error.issues) {
         const field = issue.path[0] as 'email' | 'phone' | 'username'
         errors[field] = issue.message
      }
   }
   /* A username alone is not a way in, and a customer password without a
      username opens nothing: the pair travels together or not at all when
      there is no email or phone to fall back on. */
   if (form.customerPassword && !form.username.trim()) {
      errors.customerPassword = adminUsersT('customerPasswordNeedsUsername')
   } else if (
      form.username.trim() &&
      !form.customerPassword &&
      !form.email.trim() &&
      !form.phone.trim()
   ) {
      errors.customerPassword = adminUsersT('customerCredentialContactRequired')
   }
   if (
      form.customerPassword &&
      validateNewPassword(form.customerPassword, form.customerPassword)
   ) {
      errors.customerPassword = adminUsersT('passwordTooShort')
   }
   return errors
}

function validateAddress(form: FormState): StepErrors {
   /* The address is optional as a whole, but a half-filled one is not: a street
      with no city is a row nobody can ship to. */
   if (!form.address.trim() && !form.city.trim()) return {}
   const errors: StepErrors = {}
   if (!form.address.trim()) errors.address = runtimeT('messageLine77')
   if (!form.city.trim()) errors.city = runtimeT('messageLine78')
   return errors
}

/** Returns a map of field → message, empty when the step is valid. */
function validateStep(step: Step, form: FormState): StepErrors {
   if (step === IDENTITY) return validateIdentity(form)
   if (step === ADDRESS) return validateAddress(form)
   return {}
}

/** The stepper's three visual states, as one string rather than a nested
    ternary inside the markup. */
function stepBadgeClass(isDone: boolean, isCurrent: boolean) {
   if (isDone) return BG_PRIMARY_TEXT_PRIMARY_FOREGROUND
   if (isCurrent) return BORDER_2_BORDER_PRIMARY
   return BORDER_BORDER_BORDER
}

export function NewCustomerWizard() {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const [step, setStep] = React.useState<Step>(IDENTITY)
   const [form, setForm] = React.useState<FormState>(EMPTY)
   const [errors, setErrors] = React.useState<
      Partial<Record<keyof FormState, string>>
   >({})
   const [pending, setPending] = React.useState(false)

   const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((current) => ({ ...current, [key]: value }))
      setErrors((current) => ({ ...current, [key]: undefined }))
   }

   const stepIndex = STEPS.indexOf(step)

   const next = () => {
      const stepErrors = validateStep(step, form)
      if (Object.keys(stepErrors).length > 0) {
         setErrors(stepErrors)
         return
      }
      /* `next` is only ever wired to the non-final steps — the last one renders
         a submit instead — so the element after this one exists. Indexing the
         tuple says that; an `if` would be a branch no run reaches. */
      setStep(STEPS[stepIndex + 1])
   }

   const submit = async () => {
      const allErrors: StepErrors = {}
      for (const candidate of STEPS)
         Object.assign(allErrors, validateStep(candidate, form))
      /* Defensive: `next` validates each step before it lets the operator leave,
         so by the time this button is reachable every step has passed. The check
         stays because the guarantee lives in another function and a future edit
         there would otherwise post a half-filled customer. */
      /* v8 ignore next 9 */
      if (Object.keys(allErrors).length > 0) {
         setErrors(allErrors)
         /* Jump back to the step that owns the first error rather than leaving
            the operator on a page with nothing wrong on it. */
         const first = STEPS.find(
            (candidate) => Object.keys(validateStep(candidate, form)).length > 0
         )
         if (first) setStep(first)
         return
      }

      setPending(true)
      try {
         const response = await fetch(API_ADMIN_USERS, {
            method: HTTP_POST_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               name: form.name,
               email: form.email,
               phone: form.phone,
               ...(form.username.trim()
                  ? { username: form.username.trim() }
                  : {}),
               ...(form.customerPassword
                  ? { customerPassword: form.customerPassword }
                  : {}),
               ...(form.address.trim() || form.city.trim()
                  ? {
                       address: {
                          address: form.address,
                          city: form.city,
                          postalCode: form.postalCode || undefined,
                       },
                    }
                  : {}),
               subscribeEmail: form.subscribeEmail,
               subscribePhone: form.subscribePhone,
            }),
         })

         if (!response.ok) {
            const payload = (await response.json().catch(() => ({}))) as {
               message?: string
            }
            /* The machine codes the route sends, translated here rather than
               shown raw: an operator reading `EMAIL_TAKEN` learns nothing. */
            const known = [
               'EMAIL_TAKEN',
               'PHONE_TAKEN',
               'USERNAME_TAKEN',
               'INVALID_USER',
            ]
            /* Back to the step that owns the field, or the message is
               rendered on a step that does not contain it. */
            switch (payload.message) {
               case EMAIL_TAKEN_2: {
                  setErrors({ email: runtimeT('emailLine177') })
                  setStep(IDENTITY)
                  break
               }
               case PHONE_TAKEN_2: {
                  setErrors({ phone: runtimeT('phoneLine182') })
                  setStep(IDENTITY)
                  break
               }
               case USERNAME_TAKEN_2: {
                  setErrors({ username: t('customerUsernameTaken') })
                  setStep(IDENTITY)
                  break
               }
               default: {
                  if (!known.includes(payload.message ?? '')) {
                     toast.error(t('createFailed'))
                  }
               }
            }
            return
         }

         const { id } = (await response.json()) as { id: string }
         toast.success(t('createSuccess'))
         const formatAdminUsersLine224 = () => {
            const formatted = `/admin/users/${id}` as const
            return formatted
         }
         router.push(formatAdminUsersLine224())
      } catch {
         toast.error(t('createFailed'))
      } finally {
         setPending(false)
      }
   }

   const field = (
      key: keyof FormState,
      label: string,
      options: {
         type?: string
         required?: boolean
         placeholder?: string
         hint?: string
         dir?: string
      } = {}
   ) => {
      const formatErrorLine255 = () => {
         const formatted = `error-${key}` as const
         return formatted
      }
      const formatErrorLine264 = () => {
         const formatted = `error-${key}` as const
         return formatted
      }
      return (
         <div className="space-y-1 text-sm">
            {/* The message is a sibling of the label, not a child: text inside
            `<label>` becomes part of the field's accessible name, so a
            validation message there renames the input instead of describing
            it. */}
            <label className="block space-y-1">
               <span>
                  {label}
                  {options.required ? (
                     <span className="text-destructive">
                        {runtimeT('textLine214')}
                     </span>
                  ) : null}
               </span>
               <Input
                  dir={options.dir}
                  type={options.type ?? TEXT}
                  value={form[key] as string}
                  placeholder={options.placeholder}
                  aria-invalid={Boolean(errors[key])}
                  aria-describedby={
                     errors[key] ? formatErrorLine255() : undefined
                  }
                  onChange={(event) => {
                     set(key, event.target.value as never)
                  }}
               />
            </label>
            {options.hint ? (
               <span className="block text-xs text-muted-foreground">
                  {options.hint}
               </span>
            ) : null}
            {errors[key] ? (
               <span
                  id={formatErrorLine264()}
                  className="block text-xs text-destructive"
               >
                  {errors[key]}
               </span>
            ) : null}
         </div>
      )
   }

   return (
      <div className="space-y-5">
         {/* The stepper is a list, not buttons: the steps are not navigable out
            of order, and a control that looks clickable and is not is worse
            than a label. */}
         <ol className="flex flex-wrap items-center gap-3 text-sm">
            {STEPS.map((candidate, index) => {
               const isDone = index < stepIndex
               const isCurrent = candidate === step
               const formatStepLine301 = () => {
                  const formatted = `step_${candidate}` as const
                  return formatted
               }
               return (
                  <li
                     key={candidate}
                     aria-current={isCurrent ? STEP : undefined}
                     className={[
                        'flex items-center gap-2',
                        isCurrent
                           ? 'font-semibold text-foreground'
                           : 'text-muted-foreground',
                     ].join(' ')}
                  >
                     <span
                        className={[
                           'flex size-6 items-center justify-center rounded-full text-xs',
                           stepBadgeClass(isDone, isCurrent),
                        ].join(' ')}
                     >
                        {isDone ? (
                           <CheckIcon className="size-3.5" />
                        ) : (
                           index + 1
                        )}
                     </span>
                     {t(formatStepLine301())}
                  </li>
               )
            })}
         </ol>

         {step === IDENTITY ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
               {field(NAME, t('fullNameLabel'), {
                  required: true,
                  placeholder: t('fullNamePlaceholder'),
               })}
               {field(EMAIL, t('colEmail'), { type: EMAIL })}
               {field(PHONE, t('colPhone'), {
                  placeholder: runtimeT('placeholderLine283'),
               })}
               {field(USERNAME, t('customerUsernameLabel'), {
                  dir: LTR,
                  hint: t('customerUsernameHint'),
               })}
               {field(CUSTOMER_PASSWORD, t('customerPasswordLabel'), {
                  type: PASSWORD,
                  dir: LTR,
                  hint: t('customerPasswordHint'),
               })}
            </div>
         ) : null}

         {step === ADDRESS ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
               <div className="sm:col-span-2">
                  {field(ADDRESS, t('addressLine'))}
               </div>
               {field(CITY, t('city'))}
               {field(POSTAL_CODE, t('postalCode'))}
            </div>
         ) : null}

         {step === CONSENT ? (
            <div className="space-y-3 text-sm">
               <label className="flex items-center gap-2">
                  <Checkbox
                     checked={form.subscribeEmail}
                     onCheckedChange={(checked) => {
                        set(SUBSCRIBE_EMAIL, checked === true)
                     }}
                  />
                  {t('subscribeEmail')}
               </label>
               <label className="flex items-center gap-2">
                  <Checkbox
                     checked={form.subscribePhone}
                     onCheckedChange={(checked) => {
                        set(SUBSCRIBE_PHONE, checked === true)
                     }}
                  />
                  {t('subscribePhone')}
               </label>
               <p className="text-xs text-muted-foreground">
                  {t('noPasswordNotice')}
               </p>
            </div>
         ) : null}

         <div className="flex justify-between border-t pt-3">
            <Button
               type="button"
               variant="ghost"
               onClick={() => {
                  if (stepIndex === 0) {
                     router.push(ADMIN_USERS)
                     return
                  }
                  /* Step zero cancelled above, so a previous step exists. */
                  setStep(STEPS[stepIndex - 1])
               }}
            >
               {stepIndex === 0 ? commonT(CANCEL) : commonT(PREVIOUS)}
            </Button>
            {step === CONSENT ? (
               <Button
                  type="button"
                  disabled={pending}
                  onClick={() => void submit()}
               >
                  {pending ? t('saving') : t('createCustomer')}
               </Button>
            ) : (
               <Button type="button" onClick={next}>
                  {commonT(NEXT)}
               </Button>
            )}
         </div>
      </div>
   )
}
