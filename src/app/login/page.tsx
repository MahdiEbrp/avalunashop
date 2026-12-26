import { ThemePicker } from '@/components/ui/theme-picker'
import config from '@/config/site'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { Metadata } from 'next'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'

import { UserAuthForm } from './components/user-auth-form'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_AUTH = 'auth' as const
const CONTRACT_METATITLE = 'metaTitle' as const
const CONTRACT_METADESCRIPTION = 'metaDescription' as const

const authMetaT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_AUTH,
})

export const metadata: Metadata = {
   title: authMetaT(CONTRACT_METATITLE),
   description: authMetaT(CONTRACT_METADESCRIPTION),
}

export default function AuthenticationPage() {
   const t = useTranslations(MESSAGE_NAMESPACE.auth)

   return (
      <div className="container relative h-screen flex-col items-center justify-center md:grid lg:max-w-none lg:grid-cols-2 lg:px-0">
         {/* `bg-brand-ink` alone, with white text: this panel also carried
             `bg-muted`, and the inherited foreground is near-black in the
             light theme — the same invisible-wordmark bug the admin login
             panel was rebuilt for. */}
         <div className="relative hidden bg-brand-ink h-full flex-col p-10 border-e text-white lg:flex">
            <Link
               href="/"
               className="relative z-20 flex items-center text-lg font-medium"
            >
               <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="me-2 h-6 w-6"
               >
                  <path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3" />
               </svg>
               {config.name}
            </Link>
         </div>
         <div className="p-8">
            <div className="mx-auto flex w-full flex-col justify-center space-y-6 sm:w-87.5">
               <div className="flex flex-col space-y-2 text-center">
                  <h1 className="text-2xl font-semibold tracking-normal">
                     {t('heading')}
                  </h1>
                  <p className="text-sm text-muted-foreground">
                     {t('subheading')}
                  </p>
               </div>
               <UserAuthForm />
               <ThemePicker className="mx-auto max-w-64 px-0 pb-0" />
               <p className="px-8 text-center text-sm text-muted-foreground">
                  {t('privacyPrefix')}{' '}
                  <Link
                     href="/privacy"
                     className="underline underline-offset-4 hover:text-primary"
                  >
                     {t('privacyLink')}
                  </Link>{' '}
                  {t('privacySuffix')}
               </p>
            </div>
         </div>
      </div>
   )
}
