'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuthPolicy } from '@/hooks/use-auth-policy'
import { getLocalCart, writeLocalCart } from '@/lib/cart'
import { toLatinDigits } from '@/lib/digits'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { safeNextPath } from '@/lib/site-url'
import { cn, isVariableValid } from '@/lib/utils'
import { isEmailValid, isIranianPhoneNumberValid } from '@/lib/validators'
import { Loader, MailIcon, SmartphoneIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

const EMPTY_NEXT_PATH = ''

type UserAuthFormProps = React.HTMLAttributes<HTMLDivElement> & {
   /** Embedded login keeps method state local and returns here after sign-in. */
   returnTo?: string
}

async function authFailureMessage(response: Response, fallback: string) {
   if (response.status !== 403) return fallback
   try {
      const body = (await response.json()) as {
         code?: unknown
         message?: unknown
      }
      return body.code === 'AUTH_DISABLED' && typeof body.message === 'string'
         ? body.message
         : fallback
   } catch {
      return fallback
   }
}

type RequestScope = React.RefObject<AbortController | null>

const OTP_LENGTH = 6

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
   const [localMethod, setLocalMethod] = React.useState('email')
   const { policy, policyFailed } = useAuthPolicy()
   const embedded = returnTo !== undefined
   const requestedMethod = embedded ? localMethod : searchParams.get('method')
   let method = requestedMethod
   if (policy && !policy.emailLoginEnabled) method = 'phone'
   else if (policy && !policy.phoneLoginEnabled) method = 'email'
   const next = embedded ? returnTo : searchParams.get('next')
   const requestScope = React.useRef<AbortController | null>(null)
   React.useEffect(() => {
      const controller = new AbortController()
      requestScope.current = controller
      return () => {
         controller.abort()
      }
   }, [])

   function changeMethod() {
      const nextMethod = method === 'phone' ? 'email' : 'phone'
      if (embedded) {
         setLocalMethod(nextMethod)
         return
      }
      // Allowlist navigation state; never copy contact details or OTP params.
      const query = new URLSearchParams({ method: nextMethod })
      const safeNext = safeNextPath(next, EMPTY_NEXT_PATH)
      if (safeNext) query.set('next', safeNext)
      router.replace(`${pathname}?${query.toString()}`, { scroll: false })
   }

   const [error, setError] = React.useState<string | null>(null)
   const [isLoading, setIsLoading] = React.useState<boolean>(false)
   const [fetchedOTP, setFetchedOTP] = React.useState<boolean>(false)
   const [email, setEmail] = React.useState('')
   const [phone, setPhone] = React.useState('')
   const [otp, setOtp] = React.useState('')

   if (policyFailed)
      return <p role="alert">خواندن وضعیت ورود ناموفق بود. دوباره تلاش کنید.</p>
   if (!policy) return <p role="status">در حال دریافت وضعیت ورود…</p>
   if (
      !policy.loginEnabled ||
      (!policy.emailLoginEnabled && !policy.phoneLoginEnabled)
   )
      return <p role="alert">{policy.authBlockedMessage}</p>

   return (
      <div
         className={cn('grid gap-6', className)}
         aria-busy={isLoading}
         {...props}
      >
         {fetchedOTP ? (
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
         ) : (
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
         )}
         {error && (
            <p role="alert" className="text-sm text-destructive">
               {error}
            </p>
         )}
         {/* Switching method mid-verification would send the code to the
             wrong endpoint with an empty contact, so the switch is only
             offered before a code has been requested. */}
         {!fetchedOTP && (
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
               <ChangeMethodButton
                  isLoading={
                     isLoading ||
                     !policy.emailLoginEnabled ||
                     !policy.phoneLoginEnabled
                  }
                  method={method}
                  onChange={changeMethod}
               />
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

   if (method === 'phone')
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

   async function onSubmitEmail() {
      const signal = requestScope.current?.signal
      try {
         setError(null)
         setIsLoading(true)

         const response = await fetch('/api/auth/otp/email/try', {
            signal,
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

         const response = await fetch('/api/auth/otp/phone/try', {
            signal,
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

   if (method === 'phone')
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
                  placeholder="+989123456789"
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
                  required
               />
               {isVariableValid(phone) && !isIranianPhoneNumberValid(phone) && (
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
               placeholder="name@example.com"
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
            method === 'phone'
               ? '/api/auth/otp/phone/verify'
               : '/api/auth/otp/email/verify',
            {
               signal,
               method: 'POST',
               headers: { 'Content-Type': 'application/json' },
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
            writeLocalCart({ items: [] })
            /* Return the shopper to where they were sent from (the cart sends
               them here with `next=/checkout`), never to an off-site URL. */
            const next = safeNextPath(nextParam)
            const target = new URL(next, globalThis.location.origin).toString()
            // Assigning an identical URL with a fragment is only a same-document
            // navigation; reload so the authenticated profile/cart actually load.
            if (target === globalThis.location.href)
               globalThis.location.reload()
            else globalThis.location.assign(target)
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
               placeholder="123456"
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
