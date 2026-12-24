'use client'

import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import * as React from 'react'

const API_ADMIN_AUTH_LOGOUT_PATH = '/api/admin/auth/logout' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const EMPTY_JSON_BODY = '{}' as const
const HTTP_STATUS_200 = 200

/**
 * Signing out of the admin panel.
 *
 * Shared by the desktop account menu and the mobile drawer so the two cannot
 * disagree about the endpoint, the reload, or what happens when the network
 * dies. A `200` reloads, because the session cookie is gone and every server
 * component on the page was rendered for a signed-in operator; anything else
 * leaves the page exactly as it was — the session is still live, so there is
 * nothing to recover from and nowhere to go.
 */
export function useAdminLogout() {
   const [pending, setPending] = React.useState(false)

   const logOut = React.useCallback(async () => {
      setPending(true)
      try {
         const response = await fetch(API_ADMIN_AUTH_LOGOUT_PATH, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: EMPTY_JSON_BODY,
            cache: FETCH_CACHE_NO_STORE,
         })
         if (response.status === HTTP_STATUS_200) globalThis.location.reload()
      } catch {
         /* A dead network must not leave the confirm button spinning, and it
            must not surface as an unhandled rejection either: the session is
            still live, the user is still on the page, and the only sensible
            recovery is to try again. */
      } finally {
         setPending(false)
      }
   }, [])

   return { logOut, pending }
}
