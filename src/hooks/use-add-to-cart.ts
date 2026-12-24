'use client'

import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   type LocalCartProduct,
   type LocalCartVariant,
   adjustLocalCartCount,
   findLocalCartIndexById,
   getCountInCart,
   getLocalCart,
} from '@/lib/cart'
import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { useCartContext } from '@/state/Cart'
import { useState } from 'react'

const API_CART_PATH = '/api/cart' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const

/**
 * Shared guest/member add-to-cart mutation used by the PDP buy box and the
 * sticky mobile bar. Must be used under `<CartContextProvider>`.
 *
 * `variant` is optional: products without variants keep the productId-only
 * behaviour; variant products pass the selected `LocalCartVariant` and every
 * operation (server line, guest line, count badge) is keyed by
 * product+variant, so «مشکی» and «سفید» stay separate lines.
 */
export function useAddToCart(
   product: LocalCartProduct & { isAvailable: boolean; stock?: number },
   variant?: LocalCartVariant | null
) {
   const { authenticated } = useAuthenticated()
   const { cart, dispatchCart } = useCartContext()
   const [fetching, setFetching] = useState(false)
   const variantId = variant?.id ?? null

   async function changeCount(delta: 1 | -1) {
      try {
         setFetching(true)
         const count = getCountInCart({
            cartItems: cart?.items,
            productId: product.id,
            variantId,
         })
         const nextCount = Math.max(0, count + delta)

         if (authenticated) {
            const response = await fetch(API_CART_PATH, {
               method: HTTP_POST_METHOD,
               body: JSON.stringify({
                  productId: product.id,
                  count: nextCount,
                  variantId,
               }),
               cache: FETCH_CACHE_NO_STORE,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
            })
            dispatchCart(await response.json())
            return
         }

         const localCart = getLocalCart()
         if (delta > 0) {
            if (count > 0) {
               adjustLocalCartCount(localCart, product.id, 1, variantId)
            } else {
               localCart.items.push({
                  productId: product.id,
                  variantId,
                  variant: variant ?? null,
                  product: {
                     id: product.id,
                     title: product.title,
                     description: product.description,
                     price: product.price,
                     discount: product.discount,
                     images: product.images,
                  },
                  count: 1,
               })
            }
         } else {
            const index = findLocalCartIndexById(
               localCart,
               product.id,
               variantId
            )
            if (count > 1) {
               adjustLocalCartCount(localCart, product.id, -1, variantId)
            } else if (index >= 0) {
               localCart.items.splice(index, 1)
            }
         }
         dispatchCart(localCart)
      } catch (error) {
         console.error({ error })
      } finally {
         setFetching(false)
      }
   }

   const count = getCountInCart({
      cartItems: cart?.items,
      productId: product.id,
      variantId,
   })

   return { count, fetching, changeCount }
}
