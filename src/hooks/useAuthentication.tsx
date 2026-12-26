'use client'

import { useSyncExternalStore } from 'react'

const COOKIE_SEPARATOR = ';' as const
const CUSTOMER_LOGGED_IN = 'logged-in=true' as const
const ADMIN_LOGGED_IN = 'admin-logged-in=true' as const

const unsubscribe = () => {
   /* nothing to release: the cookie is read on demand */
}

const subscribe = () => unsubscribe

interface SessionMarkers {
   customerAuthenticated: boolean
   adminAuthenticated: boolean
}

const GUEST_MARKERS: SessionMarkers = {
   customerAuthenticated: false,
   adminAuthenticated: false,
}

function readSessionMarkers(): SessionMarkers {
   try {
      const cookies = new Set(
         document.cookie.split(COOKIE_SEPARATOR).map((cookie) => cookie.trim())
      )
      return {
         customerAuthenticated: cookies.has(CUSTOMER_LOGGED_IN),
         adminAuthenticated: cookies.has(ADMIN_LOGGED_IN),
      }
   } catch (error) {
      console.error({ error })
      return GUEST_MARKERS
   }
}

let cachedMarkerKey = ''
let cachedMarkers = GUEST_MARKERS

function getSessionMarkers(): SessionMarkers {
   const markers = readSessionMarkers()
   const key = `${markers.customerAuthenticated}:${markers.adminAuthenticated}`
   if (key !== cachedMarkerKey) {
      cachedMarkerKey = key
      cachedMarkers = markers
   }
   return cachedMarkers
}

const getServerMarkers = () => GUEST_MARKERS

/**
 * Which session doors this browser holds, from the non-HttpOnly marker
 * cookies (`logged-in` / `admin-logged-in`).
 *
 * `authenticated` keeps its historical meaning — a *customer* session —
 * because cart, wishlist, profile and checkout consumers call customer
 * APIs that an admin-only session must not be sent to. Surfaces that only
 * need to know "is somebody signed in?" (header, drawer, bottom nav, login
 * pages) use `anyAuthenticated`, which is what stops an operator who is
 * signed in to the panel from being offered «ورود / ثبت‌نام» in the shop.
 *
 * Read synchronously through useSyncExternalStore rather than in an
 * effect: the previous version rendered once with `false` and only
 * corrected itself after mount, which made guards flash the login page.
 * The server snapshot stays guest so hydration matches; the real value
 * arrives on the first client render afterwards.
 */
export function useAuthenticated() {
   const markers = useSyncExternalStore(
      subscribe,
      getSessionMarkers,
      getServerMarkers
   )

   return {
      authenticated: markers.customerAuthenticated,
      customerAuthenticated: markers.customerAuthenticated,
      adminAuthenticated: markers.adminAuthenticated,
      anyAuthenticated:
         markers.customerAuthenticated || markers.adminAuthenticated,
   }
}
