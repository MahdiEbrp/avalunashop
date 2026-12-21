'use client'

import { UserAuthForm } from '@/app/login/components/user-auth-form'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { safeNextPath } from '@/lib/site-url'
import { CircleUserRoundIcon, LogInIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRef, useState } from 'react'

const CONTRACT_ACCOUNT = 'account' as const
const CONTRACT_HEADING = 'heading' as const
const CONTRACT_SUBHEADING = 'subheading' as const
const CONTRACT_PRIVACYPREFIX = 'privacyPrefix' as const
const CONTRACT_PRIVACYLINK = 'privacyLink' as const
const CONTRACT_PRIVACYSUFFIX = 'privacySuffix' as const

/** Keep a real /login fallback for new tabs/no JS; ordinary clicks stay here. */
export function GuestAuthButton({
   navigation = false,
   className,
}: Readonly<{ navigation?: boolean; className?: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.authButton)
   const authT = useTranslations(MESSAGE_NAMESPACE.auth)
   const navT = useTranslations(MESSAGE_NAMESPACE.mobileBottomNav)
   const trigger = useRef<HTMLAnchorElement>(null)
   const [returnTo, setReturnTo] = useState<string | null>(null)
   const isOpen = returnTo !== null

   const triggerLink = (
      <Link
         ref={trigger}
         href="/login"
         aria-label={navigation ? navT(CONTRACT_ACCOUNT) : t('loginRegister')}
         className={navigation ? className : undefined}
         aria-haspopup="dialog"
         aria-expanded={isOpen}
         onClick={(event) => {
            if (
               event.metaKey ||
               event.ctrlKey ||
               event.shiftKey ||
               event.altKey ||
               event.button !== 0
            )
               return
            event.preventDefault()
            const { pathname, search, hash } = globalThis.location
            setReturnTo(safeNextPath(`${pathname}${search}${hash}`))
         }}
      >
         {navigation ? (
            <>
               <CircleUserRoundIcon className="h-5 w-5" aria-hidden="true" />
               {navT(CONTRACT_ACCOUNT)}
            </>
         ) : (
            <>
               <LogInIcon className="h-5 w-5" aria-hidden="true" />
               <span className="hidden text-xs font-medium sm:inline">
                  {t('loginRegister')}
               </span>
            </>
         )}
      </Link>
   )

   return (
      <>
         {navigation ? (
            triggerLink
         ) : (
            <Button
               variant="outline"
               className="h-10 gap-1.5 px-3 md:px-4"
               asChild
            >
               {triggerLink}
            </Button>
         )}
         <Drawer
            side="left"
            isOpen={isOpen}
            onClose={() => {
               setReturnTo(null)
            }}
            title={authT(CONTRACT_HEADING)}
            onCloseAutoFocus={(event) => {
               event.preventDefault()
               trigger.current?.focus()
            }}
         >
            {isOpen && (
               <div dir="rtl" className="space-y-6 p-4">
                  <p className="text-sm text-muted-foreground">
                     {authT(CONTRACT_SUBHEADING)}
                  </p>
                  <UserAuthForm returnTo={returnTo} />
                  <p className="text-sm text-muted-foreground">
                     {authT(CONTRACT_PRIVACYPREFIX)}{' '}
                     <Link
                        href="/privacy"
                        className="underline underline-offset-4"
                        onClick={() => {
                           setReturnTo(null)
                        }}
                     >
                        {authT(CONTRACT_PRIVACYLINK)}
                     </Link>{' '}
                     {authT(CONTRACT_PRIVACYSUFFIX)}
                  </p>
               </div>
            )}
         </Drawer>
      </>
   )
}
