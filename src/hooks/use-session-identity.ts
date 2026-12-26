'use client'

import { useAuthenticated } from '@/hooks/useAuthentication'
import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { useEffect, useState } from 'react'

const API_AUTH_SESSION = '/api/auth/session' as const
const API_AUTH_REFRESH = '/api/auth/refresh' as const
const API_ADMIN_AUTH_REFRESH = '/api/admin/auth/refresh' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const ADMIN = 'admin' as const
const USER = 'user' as const

export interface ClientSessionUser {
   id: string
   name: string | null
   email: string | null
   phone: string | null
   isCustomer: boolean
   roles: string[]
}

export interface ClientSessionIdentity {
   customer: ClientSessionUser | null
   admin: ClientSessionUser | null
}

type SessionRole = typeof ADMIN | typeof USER

function isSessionUser(value: unknown): value is ClientSessionUser {
   if (!value || typeof value !== 'object') return false
   const user = value as Partial<ClientSessionUser>
   return (
      typeof user.id === 'string' &&
      (typeof user.name === 'string' || user.name === null) &&
      (typeof user.email === 'string' || user.email === null) &&
      Array.isArray(user.roles)
   )
}

function parseIdentity(value: unknown): ClientSessionIdentity | null {
   if (!value || typeof value !== 'object') return null
   const identity = value as Partial<ClientSessionIdentity>
   if (!('customer' in identity) || !('admin' in identity)) return null
   if (identity.customer !== null && !isSessionUser(identity.customer)) {
      return null
   }
   if (identity.admin !== null && !isSessionUser(identity.admin)) return null
   return {
      customer: identity.customer ?? null,
      admin: identity.admin ?? null,
   }
}

async function fetchIdentity(): Promise<ClientSessionIdentity | null> {
   const response = await fetch(API_AUTH_SESSION, {
      cache: FETCH_CACHE_NO_STORE,
   })
   if (!response.ok) return null
   return parseIdentity(await response.json())
}

async function refreshSession(role: SessionRole): Promise<boolean> {
   const endpoint = role === ADMIN ? API_ADMIN_AUTH_REFRESH : API_AUTH_REFRESH
   try {
      const response = await fetch(endpoint, {
         method: HTTP_POST_METHOD,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
         body: JSON.stringify({ role }),
         cache: FETCH_CACHE_NO_STORE,
      })
      if (response.ok) return true
      /* Admin refresh cookies minted before the per-namespace cookie path
         only travel to the legacy endpoint; one rotation there reissues
         the cookie under `/api/admin/auth`. */
      if (role !== ADMIN) return false
      const legacy = await fetch(API_AUTH_REFRESH, {
         method: HTTP_POST_METHOD,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
         body: JSON.stringify({ role }),
         cache: FETCH_CACHE_NO_STORE,
      })
      return legacy.ok
   } catch {
      return false
   }
}

/* Header, drawer and bottom nav mount together; one identity request (and
   at most one refresh per namespace) serves them all. Keyed by the marker
   pair so a login/logout reload naturally misses the cache. */
let cachedKey = ''
let cachedPromise: Promise<ClientSessionIdentity | null> | null = null

function loadIdentity(
   customerMarker: boolean,
   adminMarker: boolean
): Promise<ClientSessionIdentity | null> {
   const key = `${customerMarker}:${adminMarker}`
   if (cachedPromise && cachedKey === key) return cachedPromise

   cachedKey = key
   cachedPromise = (async () => {
      let identity = await fetchIdentity()
      if (!identity) return null

      /* The marker cookies outlive the 60-minute access tokens by design
         (they track the refresh lifetime). A missing side whose marker is
         present is an expired access token, not a logout: rotate that
         namespace's refresh token — explicitly, so holding both sessions
         cannot refresh the wrong one — and ask again. */
      const missing: SessionRole[] = []
      if (customerMarker && !identity.customer) missing.push(USER)
      if (adminMarker && !identity.admin) missing.push(ADMIN)
      if (missing.length === 0) return identity

      let refreshed = false
      for (const role of missing) {
         refreshed = (await refreshSession(role)) || refreshed
      }
      if (!refreshed) return identity

      identity = (await fetchIdentity()) ?? identity
      return identity
   })().catch(() => null)

   return cachedPromise
}

/**
 * The verified identity behind the marker cookies, for account surfaces.
 *
 * `identity === null` means "not answered yet" (or the request failed):
 * callers keep showing the marker-based account entry rather than flashing
 * «ورود / ثبت‌نام» at a signed-in operator. A resolved identity with both
 * sides null is the server saying the markers are stale, and only then may
 * the surface fall back to the guest entry.
 */
export function useSessionIdentity() {
   const auth = useAuthenticated()
   const customerMarker = auth.customerAuthenticated ?? auth.authenticated
   const adminMarker = auth.adminAuthenticated ?? false
   const [identity, setIdentity] = useState<ClientSessionIdentity | null>(null)

   useEffect(() => {
      if (!customerMarker && !adminMarker) return

      const controller = new AbortController()
      loadIdentity(customerMarker, adminMarker)
         .then((loaded) => {
            if (!controller.signal.aborted && loaded) setIdentity(loaded)
         })
         .catch(() => {
            /* Keep the marker-based entry; a failed identity read is not
               a logout. */
         })

      return () => {
         controller.abort()
      }
   }, [customerMarker, adminMarker])

   return {
      identity,
      customerMarker,
      adminMarker,
      anyMarker: customerMarker || adminMarker,
   }
}
