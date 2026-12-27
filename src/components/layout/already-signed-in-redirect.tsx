'use client'

import { useSessionIdentity } from '@/hooks/use-session-identity'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect } from 'react'

const ADMIN_PATH = '/admin' as const
const PROFILE_PATH = '/profile' as const

/**
 * Client half of the login-page redirect.
 *
 * The server redirects when the access token is still valid. When only the
 * marker + refresh cookies remain (access expired after 60 minutes), the
 * identity hook rotates the refresh token first; this component then sends
 * the already-signed-in visitor where they belong instead of leaving them
 * on a login form. A customer-only session on the admin door is *not*
 * redirected — it still needs panel credentials.
 *
 * The mirror case needs the same care: an admin-only session arriving at
 * the storefront door with an explicit safe return path (checkout sends
 * shoppers to `/login?next=/checkout`) still needs *customer* credentials,
 * so it stays on the form with a note and a panel link instead of being
 * bounced to `/admin` and losing the checkout. Without that explicit
 * return path the panel remains the admin-only session's home.
 */
export function AlreadySignedInRedirect({
   mode,
   nextPath,
   allowAdminCustomerSignIn = false,
   adminSignedIn = false,
}: Readonly<{
   mode: 'storefront' | 'admin'
   nextPath?: string
   allowAdminCustomerSignIn?: boolean
   adminSignedIn?: boolean
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.auth)
   const { identity } = useSessionIdentity()

   useEffect(() => {
      if (!identity) return
      if (mode === 'admin') {
         if (identity.admin)
            globalThis.location.assign(
               new URL(ADMIN_PATH, globalThis.location.origin).toString()
            )
         return
      }
      if (identity.customer) {
         globalThis.location.assign(nextPath ?? PROFILE_PATH)
      } else if (identity.admin && !allowAdminCustomerSignIn) {
         globalThis.location.assign(
            new URL(ADMIN_PATH, globalThis.location.origin).toString()
         )
      }
   }, [allowAdminCustomerSignIn, identity, mode, nextPath])

   const showAdminNote =
      mode === 'storefront' &&
      allowAdminCustomerSignIn &&
      !identity?.customer &&
      (adminSignedIn || Boolean(identity?.admin))

   if (!showAdminNote) return null

   return (
      <p className="bg-secondary rounded-lg px-3 py-2 text-xs">
         {t('adminSignedIn')}{' '}
         <Link
            href={ADMIN_PATH}
            className="font-medium underline underline-offset-4"
         >
            {t('goToPanel')}
         </Link>
      </p>
   )
}
