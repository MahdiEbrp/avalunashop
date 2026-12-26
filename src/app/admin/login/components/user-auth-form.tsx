'use client'

import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { Label } from '@/components/admin/ui/label'
import { toLatinDigits } from '@/lib/digits'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { isEmailValid } from '@/lib/validators'
import hardcodeMessages from '@/message/fa.json'
import { Loader } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import * as React from 'react'

const ADMIN = '/admin' as const
const PASSWORD = 'password' as const
const EMAIL = 'email' as const
const API_ADMIN_AUTH_PASSWORD = '/api/admin/auth/password' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const RESPONSE_STATUS_T_TOO_MAN_429 = 429
const API_ADMIN_AUTH_OTP_EMAIL_TRY = '/api/admin/auth/otp/email/try' as const
const STRING_SET_STEP_OTP = 'otp' as const
const API_ADMIN_AUTH_OTP_EMAIL_VERIFY =
   '/api/admin/auth/otp/email/verify' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_login_components_user_auth_form' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

type UserAuthFormProps = React.HTMLAttributes<HTMLDivElement>

const OTP_LENGTH = 6

/* Both doors end at the same place: an admin session cookie issued by the
   server and a redirect into the panel. */
function enterAdminPanel() {
   globalThis.location.assign(
      new URL(ADMIN, globalThis.location.origin).toString()
   )
}

/* Admin sign-in has two doors onto the same session: e-mail + password (set by
   the install wizard) and e-mail + OTP (the original flow, unchanged). The
   storefront form is not reused here: it posts to the customer endpoints and
   would create a customer record for an admin. */
export function UserAuthForm({
   className,
   ...props
}: Readonly<UserAuthFormProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminAuth)
   const [method, setMethod] = React.useState<'password' | 'otp'>(PASSWORD)
   const [step, setStep] = React.useState<'email' | 'otp'>(EMAIL)
   const [email, setEmail] = React.useState('')
   const [password, setPassword] = React.useState('')
   const [otp, setOtp] = React.useState('')
   const [isLoading, setIsLoading] = React.useState(false)
   const [error, setError] = React.useState<string | null>(null)

   async function loginWithPassword() {
      setError(null)
      setIsLoading(true)

      try {
         const response = await fetch(API_ADMIN_AUTH_PASSWORD, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ email, password }),
            cache: FETCH_CACHE_NO_STORE,
         })

         if (response.ok) {
            enterAdminPanel()
            return
         }

         setError(
            response.status === RESPONSE_STATUS_T_TOO_MAN_429
               ? t('tooMany')
               : t('invalidCredentials')
         )
      } catch {
         setError(t('network'))
      } finally {
         setIsLoading(false)
      }
   }

   async function requestOtp() {
      setError(null)
      setIsLoading(true)

      try {
         const response = await fetch(API_ADMIN_AUTH_OTP_EMAIL_TRY, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ email }),
            cache: FETCH_CACHE_NO_STORE,
         })

         if (!response.ok) {
            setError(
               response.status === RESPONSE_STATUS_T_TOO_MAN_429
                  ? t('tooMany')
                  : t('requestFailed')
            )
            return
         }

         setStep(STRING_SET_STEP_OTP)
      } catch {
         setError(t('network'))
      } finally {
         setIsLoading(false)
      }
   }

   async function verifyOtp() {
      setError(null)
      setIsLoading(true)

      try {
         const response = await fetch(API_ADMIN_AUTH_OTP_EMAIL_VERIFY, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ email, OTP: otp }),
            cache: FETCH_CACHE_NO_STORE,
         })

         if (response.ok) {
            enterAdminPanel()
            return
         }

         setError(
            response.status === RESPONSE_STATUS_T_TOO_MAN_429
               ? t('tooMany')
               : t('invalidCode')
         )
      } catch {
         setError(t('network'))
      } finally {
         setIsLoading(false)
      }
   }

   function useAnotherEmail() {
      setStep(EMAIL)
      setOtp('')
      setError(null)
   }

   /* The e-mail field is shared by both methods; only the second factor
      changes. */
   const emailField = (
      <div className="grid gap-1">
         <Label
            className="text-sm font-light text-foreground/60"
            htmlFor="email"
         >
            {t('email')}
         </Label>
         <Input
            id="email"
            dir="ltr"
            className="text-start"
            placeholder={runtimeT('placeholderLine143')}
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect="off"
            value={email}
            disabled={isLoading}
            onChange={(event) => {
               setEmail(event.target.value.trim())
            }}
            required
         />
      </div>
   )

   const methodToggle = (
      <Button
         type="button"
         variant="link"
         size="sm"
         className="h-auto cursor-pointer px-0 text-sm font-normal whitespace-normal text-muted-foreground underline underline-offset-4 hover:text-muted-foreground"
         onClick={() => {
            setMethod((current) =>
               current === PASSWORD ? STRING_SET_STEP_OTP : PASSWORD
            )
            setStep(EMAIL)
            setPassword('')
            setOtp('')
            setError(null)
         }}
      >
         {method === PASSWORD ? t('loginWithOtp') : t('loginWithPassword')}
      </Button>
   )

   // This is a public type discriminant, not a secret comparison.
   // eslint-disable-next-line security/detect-possible-timing-attacks -- No sensitive input is compared.
   if (method === PASSWORD) {
      return (
         <div className={cn('grid gap-6', className)} {...props}>
            <form
               className="grid gap-4"
               onSubmit={(event) => {
                  event.preventDefault()
                  void loginWithPassword()
               }}
            >
               {emailField}
               <div className="grid gap-1">
                  <Label
                     className="text-sm font-light text-foreground/60"
                     htmlFor="password"
                  >
                     {t('passwordOrRecoveryCode')}
                  </Label>
                  <Input
                     id="password"
                     dir="ltr"
                     className="text-start"
                     type="password"
                     autoComplete="current-password"
                     value={password}
                     disabled={isLoading}
                     onChange={(event) => {
                        setPassword(event.target.value)
                     }}
                     required
                  />
               </div>
               <Button
                  type="submit"
                  disabled={
                     isLoading || !isEmailValid(email) || password.length === 0
                  }
               >
                  {isLoading && <Loader className="me-2 h-4 animate-spin" />}
                  {t('loginWithPassword')}
               </Button>
               {/* A one-time recovery code is accepted in the password field,
                  which is the only way in when the mailbox is unreachable. */}
               <p className="text-xs text-muted-foreground">
                  {t('recoveryCodeHint')}
               </p>
               {methodToggle}
            </form>
            {error && (
               <p role="alert" className="text-sm text-destructive">
                  {error}
               </p>
            )}
         </div>
      )
   }

   return (
      <div className={cn('grid gap-6', className)} {...props}>
         {step === EMAIL ? (
            <form
               className="grid gap-4"
               onSubmit={(event) => {
                  event.preventDefault()
                  void requestOtp()
               }}
            >
               {emailField}
               <Button
                  type="submit"
                  disabled={isLoading || !isEmailValid(email)}
               >
                  {isLoading && <Loader className="me-2 h-4 animate-spin" />}
                  {t('requestCode')}
               </Button>
               {methodToggle}
            </form>
         ) : (
            <form
               className="grid gap-4"
               onSubmit={(event) => {
                  event.preventDefault()
                  void verifyOtp()
               }}
            >
               <div className="grid gap-1">
                  <Label
                     className="text-sm font-light text-foreground/60"
                     htmlFor="otp"
                  >
                     {t('otpLabel')}
                  </Label>
                  <Input
                     id="otp"
                     dir="ltr"
                     className="text-start tracking-normal"
                     placeholder={runtimeT('placeholderLine273')}
                     inputMode="numeric"
                     autoComplete="one-time-code"
                     maxLength={OTP_LENGTH}
                     value={otp}
                     disabled={isLoading}
                     onChange={(event) => {
                        setOtp(
                           toLatinDigits(event.target.value).replaceAll(
                              /\D/g,
                              ''
                           )
                        )
                     }}
                     required
                  />
               </div>
               <Button
                  type="submit"
                  disabled={isLoading || otp.length !== OTP_LENGTH}
               >
                  {isLoading && <Loader className="me-2 h-4 animate-spin" />}
                  {t('verifyAndLogin')}
               </Button>
               <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto cursor-pointer px-0 text-sm font-normal whitespace-normal text-muted-foreground underline underline-offset-4 hover:text-muted-foreground"
                  onClick={useAnotherEmail}
               >
                  {t('useAnotherEmail')}
               </Button>
            </form>
         )}
         {error && (
            <p role="alert" className="text-sm text-destructive">
               {error}
            </p>
         )}
      </div>
   )
}
