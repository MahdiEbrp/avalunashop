'use client'

import { Separator } from '@/components/native/separator'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { useAuthenticated } from '@/hooks/useAuthentication'
import { type LocalCartItem } from '@/lib/cart'
import { buildCartTotals } from '@/lib/mini-cart'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { isVariableValid } from '@/lib/utils'
import { useCartContext } from '@/state/Cart'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

const DATE_TOMAN_FORMAT = 'toman' as const
const STATUS_LOADING = 'loading' as const
const DEFAULT_VARIANT = 'default' as const
const ROUTE_CHECKOUT_PATH = '/checkout' as const
const ROUTE_LOGIN_NEXT_2FCHECKOUT_PATH = '/login?next=%2Fcheckout' as const

const toman = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export function Receipt() {
   const t = useTranslations(MESSAGE_NAMESPACE.cart)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const { authenticated } = useAuthenticated()
   const { loading, cart } = useCartContext()
   const items: readonly LocalCartItem[] =
      isVariableValid(cart) && isVariableValid(cart.items) ? cart.items : []

   const formatPrice = (value: number) =>
      commonT(DATE_TOMAN_FORMAT, { amount: toman.format(Math.round(value)) })

   /* Variant-aware: a variant's price/discount override inherits the product
      values when null — the same math the mini cart and checkout use. */
   const totals = buildCartTotals(items)
   const subtotal = totals.grossTotal
   const productDiscount = totals.discountTotal
   const payableBeforeShippingAndTax = totals.payableTotal
   const hasItems = items.length > 0

   return (
      <Card variant={loading ? STATUS_LOADING : DEFAULT_VARIANT} dir="rtl">
         <CardHeader className="p-4 pb-0">
            <h2 className="font-bold tracking-normal">{t('summaryTitle')}</h2>
         </CardHeader>
         <CardContent className="p-4">
            <div className="space-y-3 text-sm">
               <div className="flex justify-between gap-3">
                  <p>{t('itemsSubtotal')}</p>
                  <span>{formatPrice(subtotal)}</span>
               </div>
               <div className="flex justify-between gap-3">
                  <p>{t('productsDiscount')}</p>
                  <span className="text-success">
                     {formatPrice(productDiscount)}
                  </span>
               </div>
            </div>
            <Separator className="my-4" />
            <div className="flex justify-between gap-3 text-sm font-bold">
               <p>{t('subtotalAfterDiscount')}</p>
               <span>{formatPrice(payableBeforeShippingAndTax)}</span>
            </div>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">
               {t('checkoutNotice')}
            </p>
            {/* Checkout requires an account (order history, refunds and saved
                addresses all hang off it). Saying so here — and not only after
                the shopper commits to paying — avoids a dead end. */}
            {authenticated ? null : (
               <p
                  /* `border-border` is white at 9% in the dark theme, which
                     measures 1.29:1 here — the same invisible-edge bug the
                     admin notes had. `muted-foreground` is muted enough to
                     read as a note edge and still reaches 5.3:1 (light) and
                     6.48:1 (dark). */
                  role="note"
                  className="mt-2 rounded-lg border border-muted-foreground bg-muted/60 p-3 text-xs leading-6"
               >
                  {t('loginRequiredNotice')}
               </p>
            )}
         </CardContent>
         <Separator />
         <CardFooter className="p-4">
            {loading || !hasItems ? (
               <Button type="button" disabled className="w-full">
                  {authenticated
                     ? t('continueToShipping')
                     : t('loginToContinue')}
               </Button>
            ) : (
               <Button className="w-full" asChild>
                  <Link /* Return the shopper straight to checkout after signing in. */
                     href={
                        authenticated
                           ? ROUTE_CHECKOUT_PATH
                           : ROUTE_LOGIN_NEXT_2FCHECKOUT_PATH
                     }
                     className="w-full"
                  >
                     {authenticated
                        ? t('continueToShipping')
                        : t('loginToContinue')}
                  </Link>
               </Button>
            )}
         </CardFooter>
      </Card>
   )
}
