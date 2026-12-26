'use client'

import { Button } from '@/components/ui/button'
import { useSessionIdentity } from '@/hooks/use-session-identity'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import {
   CircleUserRoundIcon,
   LayoutDashboardIcon,
   MailCheckIcon,
   SendIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

const CONTRACT_IDLE = 'idle' as const
const ROUTE_LOGIN_PATH = '/login' as const
const ROUTE_ADMIN_PATH = '/admin' as const
const ROUTE_PROFILE_PATH = '/profile' as const
const STATUS_LOADING = 'loading' as const
const API_SUBSCRIPTION_EMAIL_PATH = '/api/subscription/email' as const
const HTTP_POST_METHOD = 'POST' as const
const CONTRACT_DONE = 'done' as const
const STATUS_ERROR = 'error' as const
const ADMIN_PANEL_KEY = 'adminPanel' as const
const PROFILE_KEY = 'profile' as const
const VARIANT_SECONDARY = 'secondary' as const
const VARIANT_DEFAULT = 'default' as const

/**
 * «عضویت در خبرنامه» plus the footer's account entry.
 *
 * The subscription endpoint works on the signed-in *customer* account's
 * email, so members subscribe in place and guests are sent to /login —
 * collecting a stray address would only pretend to work. The account
 * entry follows the header's unified identity, though: an operator with
 * only a panel session gets «پنل مدیریت» here too, never «ورود و عضویت»
 * pretending nobody is signed in, and a customer gets «حساب من» beside
 * the subscribe action. Holding both sessions shows the panel entry
 * (the header's primary) and keeps subscribing available.
 */
export function NewsletterForm({
   className,
}: Readonly<{ className?: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.footer)
   const authT = useTranslations(MESSAGE_NAMESPACE.authButton)
   const { identity, customerMarker, adminMarker } = useSessionIdentity()
   const router = useRouter()
   const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>(
      CONTRACT_IDLE
   )

   /* Same stale-marker rule as the header: while the identity read is in
      flight the marker wins (no login flash for a signed-in operator);
      a resolved identity with both sides null means the markers are
      stale and the guest entry returns. */
   const hasAdmin = identity ? identity.admin !== null : adminMarker
   const hasCustomer = identity ? identity.customer !== null : customerMarker

   async function subscribe() {
      if (!hasCustomer) {
         router.push(ROUTE_LOGIN_PATH)
         return
      }
      setState(STATUS_LOADING)
      try {
         const response = await fetch(API_SUBSCRIPTION_EMAIL_PATH, {
            method: HTTP_POST_METHOD,
            cache: FETCH_CACHE_NO_STORE,
         })
         setState(response.ok ? CONTRACT_DONE : STATUS_ERROR)
      } catch {
         setState(STATUS_ERROR)
      }
   }

   let accountCta = null
   if (hasAdmin) {
      accountCta = (
         <Button asChild className="h-10 gap-1.5 px-4">
            <Link href={ROUTE_ADMIN_PATH}>
               <LayoutDashboardIcon className="h-4 w-4" aria-hidden="true" />
               {authT(ADMIN_PANEL_KEY)}
            </Link>
         </Button>
      )
   } else if (hasCustomer) {
      accountCta = (
         <Button asChild className="h-10 gap-1.5 px-4">
            <Link href={ROUTE_PROFILE_PATH}>
               <CircleUserRoundIcon className="h-4 w-4" aria-hidden="true" />
               {authT(PROFILE_KEY)}
            </Link>
         </Button>
      )
   }

   let newsletterAction = null
   if (state === CONTRACT_DONE) {
      newsletterAction = (
         <p
            role="status"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-success"
         >
            <MailCheckIcon className="h-4 w-4" aria-hidden="true" />
            {t('newsletterDone')}
         </p>
      )
   } else if (!hasAdmin || hasCustomer) {
      newsletterAction = (
         <Button
            type="button"
            variant={hasCustomer ? VARIANT_SECONDARY : VARIANT_DEFAULT}
            onClick={() => void subscribe()}
            disabled={state === STATUS_LOADING}
            className="h-10 gap-1.5 px-4"
         >
            <SendIcon className="h-4 w-4" aria-hidden="true" />
            {hasCustomer ? t('newsletterCta') : t('newsletterLoginCta')}
         </Button>
      )
   }

   return (
      <div className={className}>
         <span className="text-xs font-bold text-foreground">
            {t('newsletterTitle')}
         </span>
         <p className="mt-1 text-xs leading-4 text-muted-foreground">
            {t('newsletterHint')}
         </p>
         <div className="mt-2 flex flex-wrap items-center gap-2">
            {accountCta}
            {newsletterAction}
         </div>
         {state === STATUS_ERROR ? (
            <p role="alert" className="mt-1 text-xs font-semibold text-crimson">
               {t('newsletterError')}
            </p>
         ) : null}
      </div>
   )
}
