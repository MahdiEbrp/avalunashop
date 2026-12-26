import { LoginBrandPanel } from '@/components/admin/login-brand-panel'
import { AlreadySignedInRedirect } from '@/components/layout/already-signed-in-redirect'
import { ThemePicker } from '@/components/ui/theme-picker'
import config from '@/config/site'
import { getUnifiedSessionIdentity } from '@/lib/auth-identity'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { Metadata } from 'next'
import { createTranslator } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { UserAuthForm } from './components/user-auth-form'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_ADMINAUTH = 'adminAuth' as const
const CONTRACT_METATITLE = 'metaTitle' as const
const CONTRACT_METADESCRIPTION = 'metaDescription' as const
const CONTRACT_PRIVACYPREFIX = 'privacyPrefix' as const
const CONTRACT_PRIVACYLINK = 'privacyLink' as const
const ADMIN_PATH = '/admin'

const adminAuthMetaT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_ADMINAUTH,
})

export const metadata: Metadata = {
   title: adminAuthMetaT(CONTRACT_METATITLE),
   description: adminAuthMetaT(CONTRACT_METADESCRIPTION),
}

/**
 * Split sign-in screen.
 *
 * The old panel was a `bg-brand-ink` rectangle with the logo in `currentColor`,
 * which is inherited near-black — so the store name was invisible on the dark
 * ground. It also had nothing else on it, and the form sat on the page
 * background with no card.
 *
 * `h-dvh`, not `h-screen`: on mobile browsers `100vh` includes the URL bar and
 * the form's bottom edge falls off the screen.
 */
export default async function AuthenticationPage() {
   const t = await getTranslations(MESSAGE_NAMESPACE.adminAuth)
   const authT = await getTranslations(MESSAGE_NAMESPACE.auth)

   /* A live panel session skips the form entirely. A customer-only
      session does not: it still needs panel credentials, so the form
      stays — with a note and a way back to the customer account. */
   const identity = await getUnifiedSessionIdentity(await cookies()).catch(
      () => null
   )
   if (identity?.admin) redirect(ADMIN_PATH)

   return (
      <div className="grid min-h-dvh lg:grid-cols-2">
         <LoginBrandPanel storeName={config.name} />

         <div className="bg-background flex items-center justify-center px-4 py-10 sm:px-8">
            <div className="bg-card shadow-card w-full max-w-sm rounded-lg border border-border p-6 sm:p-8">
               <div className="mb-6 flex flex-col gap-1.5">
                  <h1 className="text-2xl font-semibold">{t('heading')}</h1>
                  <p className="text-muted-foreground text-xs">
                     {t('subheadingPassword')}
                  </p>
               </div>
               <AlreadySignedInRedirect mode="admin" />
               {identity?.customer && (
                  <p className="bg-secondary mb-4 rounded-lg px-3 py-2 text-xs">
                     {t('customerSignedIn')}{' '}
                     <Link
                        href="/profile"
                        className="font-medium underline underline-offset-4"
                     >
                        {t('goToProfile')}
                     </Link>
                  </p>
               )}
               <UserAuthForm />
               {/* Sign-in sits outside the dashboard shell, so without this
                   the theme could not be changed until after login. */}
               <ThemePicker className="mx-auto mt-6 max-w-64 px-0 pb-0" />
               <p className="text-muted-foreground mt-6 text-center text-xs">
                  {authT(CONTRACT_PRIVACYPREFIX)}{' '}
                  <Link
                     href="/privacy"
                     className="text-foreground underline underline-offset-4"
                  >
                     {authT(CONTRACT_PRIVACYLINK)}
                  </Link>
               </p>
            </div>
         </div>
      </div>
   )
}
