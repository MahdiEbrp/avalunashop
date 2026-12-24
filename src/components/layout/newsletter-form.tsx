'use client'

import { Button } from '@/components/ui/button'
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { MailCheckIcon, SendIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

const CONTRACT_IDLE = 'idle' as const
const ROUTE_LOGIN_PATH = '/login' as const
const STATUS_LOADING = 'loading' as const
const API_SUBSCRIPTION_EMAIL_PATH = '/api/subscription/email' as const
const HTTP_POST_METHOD = 'POST' as const
const CONTRACT_DONE = 'done' as const
const STATUS_ERROR = 'error' as const

/**
 * «عضویت در خبرنامه». The subscription endpoint works on the signed-in
 * account's email, so members subscribe in place and guests are sent to
 * /login — collecting a stray address would only pretend to work.
 */
export function NewsletterForm({
   className,
}: Readonly<{ className?: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.footer)
   const { authenticated } = useAuthenticated()
   const router = useRouter()
   const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>(
      CONTRACT_IDLE
   )

   async function subscribe() {
      if (!authenticated) {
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

   return (
      <div className={className}>
         <span className="text-xs font-bold text-foreground">
            {t('newsletterTitle')}
         </span>
         <p className="mt-1 text-xs leading-4 text-muted-foreground">
            {t('newsletterHint')}
         </p>
         {state === CONTRACT_DONE ? (
            <p
               role="status"
               className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-success"
            >
               <MailCheckIcon className="h-4 w-4" aria-hidden="true" />
               {t('newsletterDone')}
            </p>
         ) : (
            <Button
               type="button"
               onClick={() => void subscribe()}
               disabled={state === STATUS_LOADING}
               className="mt-2 h-10 gap-1.5 px-4"
            >
               <SendIcon className="h-4 w-4" aria-hidden="true" />
               {authenticated ? t('newsletterCta') : t('newsletterLoginCta')}
            </Button>
         )}
         {state === STATUS_ERROR ? (
            <p role="alert" className="mt-1 text-xs font-semibold text-crimson">
               {t('newsletterError')}
            </p>
         ) : null}
      </div>
   )
}
