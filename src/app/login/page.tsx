import { AlreadySignedInRedirect } from '@/components/layout/already-signed-in-redirect'
import { ThemePicker } from '@/components/ui/theme-picker'
import config from '@/config/site'
import { getUnifiedSessionIdentity } from '@/lib/auth-identity'
import { readAuthPolicy } from '@/lib/auth-policy'
import { usernameSubtitle } from '@/lib/login-subtitle'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { safeStorefrontNextPath } from '@/lib/site-url'
import messages from '@/message/fa.json'
import { Metadata } from 'next'
import { createTranslator } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { UserAuthForm } from './components/user-auth-form'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_AUTH = 'auth' as const
const CONTRACT_METATITLE = 'metaTitle' as const
const CONTRACT_METADESCRIPTION = 'metaDescription' as const
const PROFILE_PATH = '/profile'
const ADMIN_PATH = '/admin'
const INVALID_NEXT_PATH = ''

const authMetaT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_AUTH,
})

export const metadata: Metadata = {
   title: authMetaT(CONTRACT_METATITLE),
   description: authMetaT(CONTRACT_METADESCRIPTION),
}

export default async function AuthenticationPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<{ next?: string | string[]; method?: string }>
}>) {
   const t = await getTranslations(MESSAGE_NAMESPACE.auth)

   /* Already signed in on either door: this form is usually not for you.
      A customer goes to their safe return path (or profile). An admin-only
      session also goes to the panel — unless the visit carries an explicit
      safe storefront return path, as checkout's «ورود» does
      (`/login?next=/checkout`): that shopper still needs customer
      credentials, so the form stays, with a panel note/link, and the OTP
      flow returns to `next` afterwards. Unsafe, absent, login-loop and
      panel return paths keep the old panel redirect. */
   const identity = await getUnifiedSessionIdentity(await cookies()).catch(
      () => null
   )
   const policy = await readAuthPolicy().catch(() => null)
   const params = searchParams ? await searchParams : {}
   const explicitNextPath = safeStorefrontNextPath(
      Array.isArray(params.next) ? params.next[0] : params.next,
      INVALID_NEXT_PATH
   )
   const allowAdminCustomerSignIn = explicitNextPath !== INVALID_NEXT_PATH
   const nextPath = explicitNextPath || PROFILE_PATH
   if (identity?.customer) redirect(nextPath)
   if (identity?.admin && !allowAdminCustomerSignIn) redirect(ADMIN_PATH)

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
                     {usernameSubtitle(params.method, policy)
                        ? t('subheadingUsername')
                        : t('subheading')}
                  </p>
               </div>
               <AlreadySignedInRedirect
                  mode="storefront"
                  nextPath={nextPath}
                  allowAdminCustomerSignIn={allowAdminCustomerSignIn}
                  adminSignedIn={Boolean(identity?.admin)}
               />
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
