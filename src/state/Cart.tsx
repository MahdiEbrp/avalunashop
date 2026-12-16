'use client'

import { publishLocalCart, useLocalCart } from '@/hooks/use-local-cart'
import { type LocalCartItem } from '@/lib/cart'
import { isVariableValid } from '@/lib/utils'
import { UserContextProvider, useUserContext } from '@/state/User'
import React, { createContext, useContext, useState } from 'react'

/* `unknown` items, not `null`: the guest cart (`LocalCart`) and the server cart
   are different shapes, and every consumer only reads `items`. Typing the
   default as `null` made `cart` `never` under `strictNullChecks`, so each guard
   had to be re-asserted at the call site.

   The line type is `LocalCartItem`, not the narrower `{productId, count}`: a
   guest line carries the whole product, so a caller that dispatches one has to
   be allowed to. */
interface CartContextValue {
   cart: { items: readonly LocalCartItem[] } | null
   loading: boolean
   refreshCart: () => void
   dispatchCart: (next: { items: readonly LocalCartItem[] }) => void
}

const defaultCartContext: CartContextValue = {
   cart: null,
   loading: true,
   /* The default context is inert: every consumer sits under the provider. */
   refreshCart: () => {
      /* nothing to refresh */
   },
   dispatchCart: (_next: { items: readonly LocalCartItem[] }) => {
      /* nothing to dispatch */
   },
}

const CartContext = createContext<CartContextValue | null>(null)

export const useCartContext = () => {
   return useContext(CartContext) ?? defaultCartContext
}

export const CartContextProvider = ({
   children,
}: Readonly<{ children: React.ReactNode }>) => {
   const parent = useContext(CartContext)
   // Standalone widgets still work, but never fork a storefront cart.
   if (parent) return <>{children}</>
   return (
      <UserContextProvider>
         <CartStateProvider>{children}</CartStateProvider>
      </UserContextProvider>
   )
}

function CartStateProvider({
   children,
}: Readonly<{ children: React.ReactNode }>) {
   const { user, loading: userLoading } = useUserContext()

   /* Guests: read live from localStorage through useSyncExternalStore, so no
      effect has to copy it into state. */
   const localCart = useLocalCart()

   /* Signed in: adopt the server copy during render — React's documented
      "adjust state when a prop changes" pattern — instead of an effect. */
   /* The server cart keeps its `userId`; consumers only need `items`, so the
      state is the wider shape and the context exposes the narrower one. */
   const [serverCart, setServerCart] = useState<LocalCartItem[] | null>(null)
   const [syncedUser, setSyncedUser] = useState<unknown>(null)

   if (isVariableValid(user) && user !== syncedUser) {
      setSyncedUser(user)
      setServerCart(user.cart ? [...user.cart.items] : null)
   }

   const guestCart = userLoading ? null : localCart
   const cart: CartContextValue['cart'] = isVariableValid(user)
      ? { items: serverCart ?? user.cart?.items ?? [] }
      : guestCart

   const dispatchCart: CartContextValue['dispatchCart'] = (next) => {
      if (userLoading) return
      if (isVariableValid(user)) {
         setServerCart([...next.items])
      } else {
         publishLocalCart({ items: [...next.items] })
      }
   }

   const refreshCart = () => {
      if (isVariableValid(user))
         setServerCart(user.cart ? [...user.cart.items] : null)
   }

   const loading = cart === null

   return (
      <CartContext.Provider
         value={{ cart, loading, refreshCart, dispatchCart }}
      >
         {children}
      </CartContext.Provider>
   )
}
