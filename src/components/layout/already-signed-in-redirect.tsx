'use client'

import { useSessionIdentity } from '@/hooks/use-session-identity'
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
 */
export function AlreadySignedInRedirect({
   mode,
   nextPath,
}: Readonly<{ mode: 'storefront' | 'admin'; nextPath?: string }>) {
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
      } else if (identity.admin) {
         globalThis.location.assign(
            new URL(ADMIN_PATH, globalThis.location.origin).toString()
         )
      }
   }, [identity, mode, nextPath])

   return null
}
