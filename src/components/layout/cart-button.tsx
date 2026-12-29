'use client'

import { buildMiniCart } from '@/lib/mini-cart'
import {
   CART_POPOVER_CLOSE_DELAY_MS,
   STOREFRONT_MESSAGE_NAMESPACE,
   STORE_LOCALE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { CartContextProvider, useCartContext } from '@/state/Cart'
import { ShoppingBasketIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { MiniCart } from './mini-cart'

const faCount = new Intl.NumberFormat(STORE_LOCALE)

/**
 * Cart trigger for the header. Desktop: hover/focus popover with the mini
 * cart. Everywhere: the big count badge; on mobile tapping navigates to
 * /cart (as before). Badge count comes from the real cart context.
 */
export function CartButton({ className }: Readonly<{ className?: string }>) {
   return (
      <CartContextProvider>
         <CartButtonInner className={className} />
      </CartContextProvider>
   )
}

function CartButtonInner({ className }: Readonly<{ className?: string }>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.miniCart)
   const { cart } = useCartContext()
   const data = buildMiniCart(cart?.items ?? [])
   const [open, setOpen] = useState(false)
   const closeTimer = useRef<ReturnType<typeof globalThis.setTimeout> | null>(
      null
   )

   useEffect(
      () => () => {
         if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
      },
      []
   )

   const openNow = () => {
      if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
      setOpen(true)
   }
   const scheduleClose = () => {
      if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
      closeTimer.current = globalThis.setTimeout(() => {
         setOpen(false)
      }, CART_POPOVER_CLOSE_DELAY_MS)
   }

   return (
      <div
         role="presentation"
         className={cn('relative', className)}
         onMouseEnter={openNow}
         onMouseLeave={scheduleClose}
      >
         <Link
            href="/cart"
            aria-label={t('cartAria', {
               count: faCount.format(data.itemsCount),
            })}
            onFocus={openNow}
            onBlur={scheduleClose}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition hover:bg-secondary"
         >
            <ShoppingBasketIcon className="h-6 w-6" aria-hidden="true" />
            {data.itemsCount > 0 ? (
               <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-digikala px-1 text-xs font-black tabular-nums leading-none text-digikala-foreground">
                  {faCount.format(data.itemsCount)}
               </span>
            ) : null}
         </Link>

         {/* Desktop popover only; mobile taps go straight to /cart */}
         {open ? (
            <div className="absolute end-0 top-[calc(100%+0.6rem)] z-50 hidden lg:block">
               <MiniCart
                  data={data}
                  freeShippingNote={t('freeShippingNote')}
                  viewCartLabel={t('viewCart')}
                  checkoutLabel={t('checkout')}
                  emptyLabel={t('empty')}
               />
            </div>
         ) : null}
      </div>
   )
}
