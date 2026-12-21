'use client'

import { useAuthenticated } from '@/hooks/useAuthentication'
import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { isVariableValid } from '@/lib/utils'
import React, { createContext, useContext, useEffect, useState } from 'react'

const PROFILE_API_PATH = '/api/profile'

/* The subset of `GET /api/profile` the client reads. Declared rather than
   inferred from `null`, which made every consumer's `user` type `never`. */
export interface SessionUser {
   id: string
   name?: string | null
   email?: string | null
   phone?: string | null
   cart?: {
      userId: string
      items: readonly { productId: string; count: number }[]
   } | null
}

interface UserContextValue {
   user: SessionUser | null
   loading: boolean
   refreshUser: () => void
}

const defaultUserContext: UserContextValue = {
   user: null,
   loading: true,
   refreshUser: () => {
      /* nothing to refresh */
   },
}

const UserContext = createContext<UserContextValue | null>(null)

export const useUserContext = () => {
   return useContext(UserContext) ?? defaultUserContext
}

export const UserContextProvider = ({
   children,
}: Readonly<{ children: React.ReactNode }>) => {
   const parent = useContext(UserContext)
   if (parent) return <>{children}</>
   return <UserStateProvider>{children}</UserStateProvider>
}

function UserStateProvider({
   children,
}: Readonly<{ children: React.ReactNode }>) {
   const { authenticated } = useAuthenticated()

   const [user, setUser] = useState<SessionUser | null>(null)

   const refreshUser = async () => {
      try {
         if (!authenticated) return

         const response = await fetch(PROFILE_API_PATH, {
            cache: FETCH_CACHE_NO_STORE,
         })

         const json = await response.json()

         if (isVariableValid(json)) setUser(json)
      } catch (error) {
         console.error({ error })
      }
   }

   useEffect(() => {
      if (!authenticated) return

      let cancelled = false

      async function fetchProfile() {
         try {
            const response = await fetch(PROFILE_API_PATH, {
               cache: FETCH_CACHE_NO_STORE,
            })

            const json = await response.json()

            if (!cancelled && isVariableValid(json)) setUser(json)
         } catch (error) {
            console.error({ error })
         }
      }

      void fetchProfile()

      return () => {
         cancelled = true
      }
   }, [authenticated])

   /* Derived rather than stored: a signed-in visitor is loading until the
      profile lands, a guest never is. Storing it meant a synchronous
      setState in the effect above. */
   const loading = authenticated && user === null

   /* The provider advertises a fire-and-forget refresh: callers re-render from
      `user`, they never await the fetch. */
   const refresh = () => {
      void refreshUser()
   }

   return (
      <UserContext.Provider value={{ user, loading, refreshUser: refresh }}>
         {children}
      </UserContext.Provider>
   )
}
