'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuthPolicy } from '@/hooks/use-auth-policy'
import { getLocalCart, writeLocalCart } from '@/lib/cart'
import { toLatinDigits } from '@/lib/digits'
import { validateNewPassword } from '@/lib/password-policy'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { safeStorefrontNextPath } from '@/lib/site-url'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { isValidUsername, normalizeUsername } from '@/lib/username'
import { cn } from '@/lib/utils'
import { isEmailValid, isIranianPhoneNumberValid } from '@/lib/validators'
import hardcodeMessages from '@/message/fa.json'
import { Loader, MailIcon, SmartphoneIcon, UserIcon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

const AUTH_DISABLED_2 = 'AUTH_DISABLED' as const
const EMAIL = 'email' as const
const METHOD = 'method' as const
const PHONE = 'phone' as const
const USERNAME = 'username' as const
const REGISTER = 'register' as const
const LOGIN_MODE = 'login' as const
const NEXT = 'next' as const
const API_AUTH_OTP_EMAIL_TRY = '/api/auth/otp/email/try' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const API_AUTH_OTP_PHONE_TRY = '/api/auth/otp/phone/try' as const
const API_AUTH_OTP_PHONE_VERIFY = '/api/auth/otp/phone/verify' as const
const API_AUTH_OTP_EMAIL_VERIFY = '/api/auth/otp/email/verify' as const
const API_AUTH_PASSWORD_LOGIN = '/api/auth/password/login' as const
const API_AUTH_PASSWORD_REGISTER = '/api/auth/password/register' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_login_components_user_auth_form' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const EMPTY_NEXT_PATH = ''

type UserAuthFormProps = React.HTMLAttributes<HTMLDivElement> & {
   /** Embedded login keeps method state local and returns here after sign-in. */
   returnTo?: string
}

const PERSIAN_FAILURE_CODES = new Set([
   AUTH_DISABLED_2,
   'USERNAME_TAKEN',
   'INVALID_USERNAME',
   'PASSWORD_TOO_SHORT',
   'PASSWORD_TOO_LONG',
   'PASSWORD_MISMATCH',
])

async function authFailureMessage(response: Response, fallback: string) {
   try {
      const body = (await response.json()) as {
         code?: unknown
         message?: unknown
      }
      return typeof body.code === 'string' &&
         PERSIAN_FAILURE_CODES.has(body.code) &&
         typeof body.message === 'string'
         ? body.message
         : fallback
   } catch {
      return fallback
   }
}

/** Clear the guest cart copy and return to the safe `next` path. */
function finishSignIn(nextParam: string | null) {
   writeLocalCart({ items: [] })
   const next = safeStorefrontNextPath(nextParam)
   const target = new URL(next, globalThis.location.origin).toString()
   // Assigning an identical URL with a fragment is only a same-document
   // navigation; reload so the authenticated profile/cart actually load.
   if (target === globalThis.location.href) globalThis.location.reload()
   else globalThis.location.assign(target)
}

type RequestScope = React.RefObject<AbortController | null>

const OTP_LENGTH = 6

interface AuthPolicyShape {
   emailLoginEnabled: boolean
   phoneLoginEnabled: boolean
   usernameLoginEnabled: boolean
}

/** The sign-in doors the panel currently leaves open, in display order. */
function enabledMethodsFor(policy: AuthPolicyShape | null): string[] {
   if (!policy) return []
   return [
      ...(policy.emailLoginEnabled ? [EMAIL] : []),
      ...(policy.phoneLoginEnabled ? [PHONE] : []),
      ...(policy.usernameLoginEnabled ? [USERNAME] : []),
   ]
}

/** The requested door when it is open, else the first open one. */
function resolveMethod(
   requestedMethod: string | null,
   enabledMethods: string[]
): string {
   if (requestedMethod && enabledMethods.includes(requestedMethod)) {
      return requestedMethod
   }
   return enabledMethods[0] ?? EMAIL
}

/* The contact details and the code live in component state, never in the URL.
   A query string ends up in browser history, server logs and Referer headers.
   Only the login method and a safe return path stay in the URL. */
export function UserAuthForm({
   className,
   returnTo,
   ...props
}: Readonly<UserAuthFormProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.auth)
   const router = useRouter()
   const pathname = usePathname()
   const searchParams = useSearchParams()
   const [localMethod, setLocalMethod] = React.useState<string>(EMAIL)
   const { policy, policyFailed } = useAuthPolicy()
   const embedded = returnTo !== undefined
   const requestedMethod = embedded ? localMethod : searchParams.get(METHOD)
   const enabledMethods = enabledMethodsFor(policy)
   const method = resolveMethod(requestedMethod, enabledMethods)
   const next = embedded ? returnTo : searchParams.get(NEXT)
   const requestScope = React.useRef<AbortController | null>(null)
   React.useEffect(() => {
      const controller = new AbortController()
      requestScope.current = controller
      return () => {
         controller.abort()
      }
   }, [])

   function changeMethod(nextMethod: string) {
      if (embedded) {
         setLocalMethod(nextMethod)
         return
      }
      // Allowlist navigation state; never copy contact details or OTP params.
      const query = new URLSearchParams({ method: nextMethod })
      const safeNext = safeStorefrontNextPath(next, EMPTY_NEXT_PATH)
      if (safeNext) query.set(NEXT, safeNext)
      const formatPathnameQueryToStringLine106 = () => {
         const formatted = `${pathname}?${query.toString()}` as const
         return formatted
      }
      router.replace(formatPathnameQueryToStringLine106(), { scroll: false })
   }

   const [error, setError] = React.useState<string | null>(null)
   const [isLoading, setIsLoading] = React.useState<boolean>(false)
   const [fetchedOTP, setFetchedOTP] = React.useState<boolean>(false)
   const [email, setEmail] = React.useState('')
   const [phone, setPhone] = React.useState('')
   const [otp, setOtp] = React.useState('')

   if (policyFailed) return <p role="alert">{runtimeT('textLine97')}</p>
   if (!policy) return <p role="status">{runtimeT('textLine98')}</p>
   if (!policy.loginEnabled || enabledMethods.length === 0)
      return <p role="alert">{policy.authBlockedMessage}</p>

   let methodForm: React.ReactNode
   if (fetchedOTP) {
      methodForm = (
         <VerifyComponents
            method={method}
            requestScope={requestScope}
            setError={setError}
            isLoading={isLoading}
            setIsLoading={setIsLoading}
            email={email}
            phone={phone}
            otp={otp}
            setOtp={setOtp}
            nextParam={next}
         />
      )
   } else if (method === USERNAME) {
      methodForm = (
         <UsernameComponents
            requestScope={requestScope}
            setError={setError}
            isLoading={isLoading}
            setIsLoading={setIsLoading}
            nextParam={next}
            canRegister={policy.signupEnabled !== false}
         />
      )
   } else {
      methodForm = (
         <TryComponents
            method={method}
            requestScope={requestScope}
            setError={setError}
            isLoading={isLoading}
            setIsLoading={setIsLoading}
            setFetchedOTP={setFetchedOTP}
            email={email}
            setEmail={setEmail}
            phone={phone}
            setPhone={setPhone}
         />
      )
   }

   return (
      <div
         className={cn('grid gap-6', className)}
         aria-busy={isLoading}
         {...props}
      >
         {methodForm}
         {error && (
            <p role="alert" className="text-sm text-destructive">
               {error}
            </p>
         )}
         {/* Switching method mid-verification would send the code to the
             wrong endpoint with an empty contact, so the switch is only
             offered before a code has been requested. */}
         {!fetchedOTP && enabledMethods.length > 1 && (
            <>
               <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                     <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                     <span className="bg-background px-2 text-muted-foreground">
                        {t('orContinueWith')}
                     </span>
                  </div>
               </div>
               {enabledMethods
                  .filter((candidate) => candidate !== method)
                  .map((candidate) => (
                     <ChangeMethodButton
                        key={candidate}
                        isLoading={isLoading}
                        method={candidate}
                        onChange={() => {
                           changeMethod(candidate)
                        }}
                     />
                  ))}
            </>
         )}
      </div>
   )
}

type ChangeMethodButtonProps = Readonly<{
   isLoading: boolean
   method: string | null
   onChange: () => void
}>

function ChangeMethodButton({
   isLoading,
   method,
   onChange,
}: ChangeMethodButtonProps) {
   const t = useTranslations(MESSAGE_NAMESPACE.auth)

   if (method === USERNAME)
      return (
         <Button onClick={onChange} disabled={isLoading} type="button">
            {isLoading ? (
               <Loader className="me-2 h-4 animate-spin" />
            ) : (
               <UserIcon className="me-2 h-4" />
            )}
            {t('username')}
         </Button>
      )

   if (method === EMAIL)
      return (
         <Button onClick={onChange} disabled={isLoading} type="button">
            {isLoading ? (
               <Loader className="me-2 h-4 animate-spin" />
            ) : (
               <MailIcon className="me-2 h-4" />
            )}
            {t('email')}
         </Button>
      )

   return (
      <Button onClick={onChange} disabled={isLoading} type="button">
         {isLoading ? (
            <Loader className="me-2 h-4 animate-spin" />
         ) : (
            <SmartphoneIcon className="me-2 h-4" />
         )}
         {t('phone')}
      </Button>
   )
}

type TryComponentsProps = Readonly<{
   method: string | null
   requestScope: RequestScope
   setError: (message: string | null) => void
   isLoading: boolean
   setIsLoading: React.Dispatch<React.SetStateAction<boolean>>
   setFetchedOTP: React.Dispatch<React.SetStateAction<boolean>>
   email: string
   setEmail: React.Dispatch<React.SetStateAction<string>>
   phone: string
   setPhone: React.Dispatch<React.SetStateAction<string>>
}>

function TryComponents({
   method,
   requestScope,
   setError,
   isLoading,
   setIsLoading,
   setFetchedOTP,
   email,
   setEmail,
   phone,
   setPhone,
}: TryComponentsProps) {
   const t = useTranslations(MESSAGE_NAMESPACE.auth)
   const [phoneTouched, setPhoneTouched] = React.useState(false)

   async function onSubmitEmail() {
      const signal = requestScope.current?.signal
      try {
         setError(null)
         setIsLoading(true)

         const response = await fetch(API_AUTH_OTP_EMAIL_TRY, {
            signal,
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ email }),
            cache: FETCH_CACHE_NO_STORE,
         })

         if (signal?.aborted) return
         if (response.ok) {
            setFetchedOTP(true)
         } else {
            setError(await authFailureMessage(response, t('requestFailed')))
         }
      } catch (error) {
         if (!signal?.aborted) {
            console.error({ error })
            setError(t('networkError'))
         }
      } finally {
         setIsLoading(false)
      }
   }

   async function onSubmitPhone() {
      const signal = requestScope.current?.signal
      try {
         setError(null)
         setIsLoading(true)

         const response = await fetch(API_AUTH_OTP_PHONE_TRY, {
            signal,
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ phone }),
            cache: FETCH_CACHE_NO_STORE,
         })

         if (signal?.aborted) return
         if (response.ok) {
            setFetchedOTP(true)
         } else {
            setError(await authFailureMessage(response, t('requestFailed')))
         }
      } catch (error) {
         if (!signal?.aborted) {
            console.error({ error })
            setError(t('networkError'))
         }
      } finally {
         setIsLoading(false)
      }
   }

   if (method === PHONE)
      return (
         <>
            <div className="grid gap-1">
               <Label variant="subtle" htmlFor="phone">
                  {t('phone')}
               </Label>
               <Input
                  id="phone"
                  dir="ltr"
                  className="text-start"
                  placeholder={runtimeT('placeholderLine308')}
                  type="tel"
                  inputMode="tel"
                  autoCapitalize="none"
                  autoComplete="tel"
                  autoCorrect="off"
                  value={phone}
                  disabled={isLoading}
                  onChange={(event) => {
                     setPhone(toLatinDigits(event.target.value).trim())
                  }}
                  onBlur={() => {
                     setPhoneTouched(true)
                  }}
                  required
               />
               {phoneTouched &&
                  phone.length > 0 &&
                  !isIranianPhoneNumberValid(phone) && (
                     <p className="mt-2 text-sm text-destructive">
                        {t('invalidPhone')}
                     </p>
                  )}
            </div>
            <Button
               onClick={() => {
                  void onSubmitPhone()
               }}
               disabled={isLoading || !isIranianPhoneNumberValid(phone)}
            >
               {isLoading && <Loader className="me-2 h-4 animate-spin" />}
               {t('loginWithPhone')}
            </Button>
         </>
      )

   return (
      <>
         <div className="grid gap-1">
            <Label variant="subtle" htmlFor="email">
               {t('email')}
            </Label>
            <Input
               id="email"
               dir="ltr"
               className="text-start"
               placeholder={runtimeT('placeholderLine349')}
               type="email"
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
         <Button
            onClick={() => {
               void onSubmitEmail()
            }}
            disabled={isLoading || !isEmailValid(email)}
         >
            {isLoading && <Loader className="me-2 h-4 animate-spin" />}
            {t('loginWithEmail')}
         </Button>
      </>
   )
}

type VerifyComponentsProps = Readonly<{
   method: string | null
   nextParam: string | null
   requestScope: RequestScope
   setError: (message: string | null) => void
   isLoading: boolean
   setIsLoading: React.Dispatch<React.SetStateAction<boolean>>
   email: string
   phone: string
   otp: string
   setOtp: React.Dispatch<React.SetStateAction<string>>
}>

function VerifyComponents({
   method,
   nextParam,
   requestScope,
   setError,
   isLoading,
   setIsLoading,
   email,
   phone,
   otp,
   setOtp,
}: VerifyComponentsProps) {
   const t = useTranslations(MESSAGE_NAMESPACE.auth)

   async function onVerifyOTP() {
      const signal = requestScope.current?.signal
      try {
         setError(null)
         setIsLoading(true)

         const response = await fetch(
            method === PHONE
               ? API_AUTH_OTP_PHONE_VERIFY
               : API_AUTH_OTP_EMAIL_VERIFY,
            {
               signal,
               method: HTTP_POST_METHOD,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
               body: JSON.stringify({
                  email,
                  phone,
                  OTP: otp,
                  /* Hand the guest cart to the server so it survives sign-in,
                     then clear the copy on this device. */
                  cart: getLocalCart(),
               }),
               cache: FETCH_CACHE_NO_STORE,
            }
         )

         if (signal?.aborted) return
         if (response.ok) {
            finishSignIn(nextParam)
         } else {
            setError(
               await authFailureMessage(response, t('verificationFailed'))
            )
         }
      } catch (error) {
         if (!signal?.aborted) {
            console.error({ error })
            setError(t('networkError'))
         }
      } finally {
         setIsLoading(false)
      }
   }

   return (
      <>
         <div className="grid gap-1">
            <Label variant="subtle" htmlFor="otp">
               {t('otpLabel')}
            </Label>
            <Input
               id="otp"
               dir="ltr"
               className="text-start"
               placeholder={runtimeT('placeholderLine465')}
               inputMode="numeric"
               autoComplete="one-time-code"
               maxLength={OTP_LENGTH}
               value={otp}
               disabled={isLoading}
               onChange={(event) => {
                  setOtp(
                     toLatinDigits(event.target.value).replaceAll(/\D/g, '')
                  )
               }}
               required
            />
         </div>
         <Button
            onClick={() => {
               void onVerifyOTP()
            }}
            disabled={isLoading || otp.length !== OTP_LENGTH}
         >
            {isLoading && <Loader className="me-2 h-4 animate-spin" />}
            {t('verifyAndLogin')}
         </Button>
      </>
   )
}

type UsernameComponentsProps = Readonly<{
   requestScope: RequestScope
   setError: (message: string | null) => void
   isLoading: boolean
   setIsLoading: React.Dispatch<React.SetStateAction<boolean>>
   nextParam: string | null
   canRegister: boolean
}>

/**
 * Username + password sign-in, with registration as a mode of the same form.
 * The password only ever travels in the POST body — never the URL — and the
 * guest cart rides along exactly as it does on OTP verification.
 */
function UsernameComponents({
   requestScope,
   setError,
   isLoading,
   setIsLoading,
   nextParam,
   canRegister,
}: UsernameComponentsProps) {
   const t = useTranslations(MESSAGE_NAMESPACE.auth)
   const [mode, setMode] = React.useState<string>(LOGIN_MODE)
   const [username, setUsername] = React.useState('')
   const [password, setPassword] = React.useState('')
   const [confirmPassword, setConfirmPassword] = React.useState('')
   const [name, setName] = React.useState('')
   const [usernameTouched, setUsernameTouched] = React.useState(false)
   const [passwordTouched, setPasswordTouched] = React.useState(false)
   const [confirmTouched, setConfirmTouched] = React.useState(false)

   const registering = mode === REGISTER
   const usernameValid = isValidUsername(username)
   const passwordProblem = registering
      ? validateNewPassword(password, confirmPassword)
      : null
   const canSubmit =
      usernameValid &&
      password.length > 0 &&
      (!registering || passwordProblem === null)

   async function onSubmit() {
      const signal = requestScope.current?.signal
      try {
         setError(null)
         setIsLoading(true)

         const response = await fetch(
            registering ? API_AUTH_PASSWORD_REGISTER : API_AUTH_PASSWORD_LOGIN,
            {
               signal,
               method: HTTP_POST_METHOD,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
               body: JSON.stringify({
                  username: normalizeUsername(username),
                  password,
                  ...(registering
                     ? {
                          confirmPassword,
                          ...(name.trim() ? { name: name.trim() } : {}),
                       }
                     : {}),
                  cart: getLocalCart(),
               }),
               cache: FETCH_CACHE_NO_STORE,
            }
         )

         if (signal?.aborted) return
         if (response.ok) {
            finishSignIn(nextParam)
         } else {
            setError(
               await authFailureMessage(response, t('invalidCredentials'))
            )
         }
      } catch (error) {
         if (!signal?.aborted) {
            console.error({ error })
            setError(t('networkError'))
         }
      } finally {
         setIsLoading(false)
      }
   }

   return (
      <>
         <div className="grid gap-1">
            <Label variant="subtle" htmlFor="username">
               {t('username')}
            </Label>
            <Input
               id="username"
               dir="ltr"
               className="text-start"
               placeholder="username"
               type="text"
               autoCapitalize="none"
               autoComplete="username"
               autoCorrect="off"
               value={username}
               disabled={isLoading}
               onChange={(event) => {
                  setUsername(event.target.value.trim())
               }}
               onBlur={() => {
                  setUsernameTouched(true)
               }}
               required
            />
            <p className="mt-1 text-xs text-muted-foreground">
               {t('usernameHint')}
            </p>
            {usernameTouched && username.length > 0 && !usernameValid && (
               <p className="mt-1 text-sm text-destructive">
                  {t('invalidUsername')}
               </p>
            )}
         </div>
         {registering && (
            <div className="grid gap-1">
               <Label variant="subtle" htmlFor="name">
                  {t('nameOptional')}
               </Label>
               <Input
                  id="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  disabled={isLoading}
                  onChange={(event) => {
                     setName(event.target.value)
                  }}
               />
            </div>
         )}
         <div className="grid gap-1">
            <Label variant="subtle" htmlFor="password">
               {t('password')}
            </Label>
            <Input
               id="password"
               dir="ltr"
               className="text-start"
               type="password"
               autoComplete={registering ? 'new-password' : 'current-password'}
               value={password}
               disabled={isLoading}
               onChange={(event) => {
                  setPassword(event.target.value)
               }}
               onBlur={() => {
                  setPasswordTouched(true)
               }}
               required
            />
            {registering && (
               <p className="mt-1 text-xs text-muted-foreground">
                  {t('passwordHint')}
               </p>
            )}
         </div>
         {registering && (
            <div className="grid gap-1">
               <Label variant="subtle" htmlFor="confirmPassword">
                  {t('confirmPassword')}
               </Label>
               <Input
                  id="confirmPassword"
                  dir="ltr"
                  className="text-start"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  disabled={isLoading}
                  onChange={(event) => {
                     setConfirmPassword(event.target.value)
                  }}
                  onBlur={() => {
                     setConfirmTouched(true)
                  }}
                  required
               />
               {passwordProblem === 'too_short' &&
                  passwordTouched &&
                  password.length > 0 && (
                     <p className="mt-1 text-sm text-destructive">
                        {t('passwordTooShort')}
                     </p>
                  )}
               {passwordProblem === 'mismatch' &&
                  confirmTouched &&
                  confirmPassword.length > 0 && (
                     <p className="mt-1 text-sm text-destructive">
                        {t('passwordMismatch')}
                     </p>
                  )}
            </div>
         )}
         <Button
            onClick={() => {
               void onSubmit()
            }}
            disabled={isLoading || !canSubmit}
         >
            {isLoading && <Loader className="me-2 h-4 animate-spin" />}
            {registering ? t('createAccountAndLogin') : t('loginWithUsername')}
         </Button>
         {canRegister && (
            <Button
               variant="ghost"
               type="button"
               disabled={isLoading}
               onClick={() => {
                  setError(null)
                  setMode(registering ? LOGIN_MODE : REGISTER)
               }}
            >
               {registering ? t('haveAccountLogin') : t('noAccountRegister')}
            </Button>
         )}
      </>
   )
}
