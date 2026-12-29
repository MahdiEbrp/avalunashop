'use client'

import { Spinner } from '@/components/native/icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   type LocalCartItem,
   adjustLocalCartCount,
   findLocalCartIndexById,
   getCountInCart,
   getLocalCart,
} from '@/lib/cart'
import { lineUnitSale } from '@/lib/mini-cart'
import { productPath } from '@/lib/product-url'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { useCartContext } from '@/state/Cart'
import { MinusIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'

const TOMAN = 'toman' as const
const API_PRODUCT = '/api/product' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const PRODUCT_REQUEST_FAILED = 'Product request failed' as const
const API_CART = '/api/cart' as const
const CART_UPDATE_FAILED = 'Cart update failed' as const
const DEFAULT_ALT = 'defaultAlt' as const

const toman = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

interface ItemProps {
   cartItem: LocalCartItem
}

export const Item = ({ cartItem }: Readonly<ItemProps>) => {
   const t = useTranslations(MESSAGE_NAMESPACE.cart)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const carouselT = useTranslations(MESSAGE_NAMESPACE.carousel)
   const { authenticated } = useAuthenticated()
   const { cart, dispatchCart } = useCartContext()
   const [fetchingCart, setFetchingCart] = useState(false)
   const [updateFailed, setUpdateFailed] = useState(false)
   const { product, productId, variant, variantId } = cartItem

   const formatPrice = (value: number) =>
      commonT(TOMAN, { amount: toman.format(value) })

   async function getProduct() {
      const response = await fetch(API_PRODUCT, {
         method: HTTP_POST_METHOD,
         body: JSON.stringify({ productId }),
         cache: FETCH_CACHE_NO_STORE,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
      })
      if (!response.ok) throw new Error(PRODUCT_REQUEST_FAILED)
      return await response.json()
   }

   async function updateCart(delta: number) {
      try {
         setFetchingCart(true)
         setUpdateFailed(false)
         const count = getCountInCart({
            cartItems: cart?.items,
            productId,
            variantId,
         })
         const nextCount = Math.max(0, count + delta)

         if (authenticated) {
            const response = await fetch(API_CART, {
               method: HTTP_POST_METHOD,
               body: JSON.stringify({
                  productId,
                  count: nextCount,
                  variantId: variantId ?? null,
               }),
               cache: FETCH_CACHE_NO_STORE,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
            })
            if (!response.ok) throw new Error(CART_UPDATE_FAILED)
            dispatchCart(await response.json())
         } else {
            const localCart = getLocalCart()
            if (delta > 0 && count > 0) {
               adjustLocalCartCount(localCart, productId, delta, variantId)
            } else if (delta > 0) {
               localCart.items.push({
                  productId,
                  variantId: variantId ?? null,
                  variant: variant ?? null,
                  product:
                     (await getProduct()) as ItemProps['cartItem']['product'],
                  count: 1,
               })
            } else if (count > 1) {
               adjustLocalCartCount(localCart, productId, delta, variantId)
            } else {
               const index = findLocalCartIndexById(
                  localCart,
                  productId,
                  variantId
               )
               if (index >= 0) localCart.items.splice(index, 1)
            }
            dispatchCart(localCart)
         }
      } catch {
         setUpdateFailed(true)
      } finally {
         setFetchingCart(false)
      }
   }

   const count = getCountInCart({
      cartItems: cart?.items,
      productId,
      variantId,
   })
   /* Rendered placeholders: a cart line whose product was deleted still has to
      draw, so every read falls back instead of asserting. Variant overrides
      inherit the product values when null, same as the DB semantics. */
   const { price: unitPrice, discount: unitDiscount } = lineUnitSale(cartItem)
   const price = unitPrice - unitDiscount
   const image = variant?.image || product?.images[0] || ''
   const isDiscounted = unitDiscount > 0
   /* «کفش — مشکی» style label; a deleted-product placeholder line still
      renders (empty title) instead of crashing. */
   const formatProductTitleVariantTitle = () => {
      const formatted = `${product?.title} — ${variant?.title}` as const
      return formatted
   }
   const title =
      product?.title && variant?.title
         ? formatProductTitleVariantTitle()
         : (product?.title ?? variant?.title ?? '')

   function renderControls() {
      if (fetchingCart) {
         return (
            <Button disabled aria-label={t('updatingCart')}>
               <Spinner />
            </Button>
         )
      }
      if (count === 0) {
         return (
            <Button onClick={() => void updateCart(1)}>{t('addToCart')}</Button>
         )
      }
      return (
         <div className="flex items-center gap-2">
            <Button
               variant="outline"
               size="icon"
               aria-label={count === 1 ? t('removeItem') : t('decreaseQty')}
               onClick={() => void updateCart(-1)}
            >
               {count === 1 ? (
                  <Trash2Icon className="h-4" aria-hidden="true" />
               ) : (
                  <MinusIcon className="h-4" />
               )}
            </Button>
            <Button disabled variant="ghost" size="icon">
               {count}
            </Button>
            <Button
               variant="outline"
               size="icon"
               aria-label={t('increaseQty')}
               onClick={() => void updateCart(1)}
            >
               <PlusIcon className="h-4" />
            </Button>
         </div>
      )
   }

   return (
      <Card dir="rtl">
         <CardHeader className="p-0 md:hidden">
            <div className="relative h-32 w-full">
               <Link
                  href={productPath(String(product?.id), product?.title ?? '')}
               >
                  <Image
                     className="rounded-t-lg object-cover"
                     src={image}
                     alt={title || carouselT(DEFAULT_ALT)}
                     fill
                     sizes="50vw"
                  />
               </Link>
            </div>
         </CardHeader>
         <CardContent className="grid grid-cols-6 gap-4 p-3">
            <div className="relative col-span-2 hidden w-full md:inline-flex">
               <Link
                  href={productPath(String(product?.id), product?.title ?? '')}
               >
                  <Image
                     className="rounded-lg object-cover"
                     src={image}
                     alt={title || carouselT(DEFAULT_ALT)}
                     fill
                  />
               </Link>
            </div>
            <div className="col-span-4 block space-y-3 text-right">
               <Link
                  href={productPath(String(product?.id), product?.title ?? '')}
               >
                  <h2 className="font-semibold">{title}</h2>
               </Link>
               {product?.description ? (
                  <p className="line-clamp-2 text-xs leading-6 text-muted-foreground">
                     {product.description}
                  </p>
               ) : null}
               <div className="flex items-center gap-2">
                  {isDiscounted ? (
                     <>
                        <Badge variant="destructive">
                           <span className="line-through">
                              {formatPrice(unitPrice)}
                           </span>
                        </Badge>
                        <strong>{formatPrice(price)}</strong>
                     </>
                  ) : (
                     <strong>{formatPrice(unitPrice)}</strong>
                  )}
               </div>
               {renderControls()}
               {updateFailed ? (
                  <p role="alert" className="text-sm text-destructive">
                     {t('updateFailed')}
                  </p>
               ) : null}
            </div>
         </CardContent>
      </Card>
   )
}
