'use client'

import { UserAuthForm } from '@/app/login/components/user-auth-form'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { safeNextPath } from '@/lib/site-url'
import { LogInIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRef, useState } from 'react'

/** Keep a real /login fallback for new tabs/no JS; ordinary clicks stay here. */
export function GuestAuthButton() {
   const t = useTranslations('authButton')
   const authT = useTranslations('auth')
   const trigger = useRef<HTMLAnchorElement>(null)
   const [returnTo, setReturnTo] = useState<string | null>(null)
   const isOpen = returnTo !== null

   return (
      <>
         <Button
            variant="outline"
            className="h-10 gap-1.5 px-3 md:px-4"
            asChild
         >
            <Link
               ref={trigger}
               href="/login"
               aria-label={t('loginRegister')}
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
               <LogInIcon className="h-5 w-5" aria-hidden="true" />
               <span className="hidden text-xs font-medium sm:inline">
                  {t('loginRegister')}
               </span>
            </Link>
         </Button>
         <Drawer
            isOpen={isOpen}
            onClose={() => {
               setReturnTo(null)
            }}
            title={authT('heading')}
            onCloseAutoFocus={(event) => {
               event.preventDefault()
               trigger.current?.focus()
            }}
         >
            {isOpen && (
               <div dir="rtl" className="space-y-6 p-4">
                  <p className="text-sm text-muted-foreground">
                     {authT('subheading')}
                  </p>
                  <UserAuthForm returnTo={returnTo} />
                  <p className="text-sm text-muted-foreground">
                     {authT('privacyPrefix')}{' '}
                     <Link
                        href="/privacy"
                        className="underline underline-offset-4"
                        onClick={() => {
                           setReturnTo(null)
                        }}
                     >
                        {authT('privacyLink')}
                     </Link>{' '}
                     {authT('privacySuffix')}
                  </p>
               </div>
            )}
         </Drawer>
      </>
   )
}
