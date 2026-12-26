'use client'

import { Spinner } from '@/components/native/icons'
import { Button } from '@/components/ui/button'
import { QuantityStepper } from '@/components/ui/quantity-stepper'
import { useAddToCart } from '@/hooks/use-add-to-cart'
import { type LocalCartProduct, type LocalCartVariant } from '@/lib/cart'
import { getPriceBreakdown } from '@/lib/price'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { CartContextProvider } from '@/state/Cart'
import { FileTextIcon, ShoppingBasketIcon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Link from 'next/link'

import { DeliveryTag } from './delivery-tag'
import { DiscountBadge } from './discount-badge'
import { PriceTag } from './price-tag'

const POLICY_TERMS = 'policyTerms' as const
const PRODUCT_IS_AVAILABLE_PROD_5 = 5

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_buy_box' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The Digikala buy box: seller line, delivery promise, price, and the CTA.
 * Once the product is in the cart the CTA morphs into a quantity stepper
 * (same contract as the guest/server cart elsewhere in the shop).
 */
export function BuyBox({
   product,
   sellerName,
   className,
   variant = null,
}: Readonly<{
   product: LocalCartProduct & {
      isAvailable: boolean
      isFastDelivery?: boolean
      stock: number
      warrantyLabel?: string
   }
   sellerName: string
   className?: string
   /** Selected variant snapshot; null/omitted for variant-less products. */
   variant?: LocalCartVariant | null
}>) {
   return (
      <CartContextProvider>
         <BuyBoxInner
            product={product}
            sellerName={sellerName}
            className={className}
            variant={variant}
         />
      </CartContextProvider>
   )
}

function BuyBoxInner({
   product,
   sellerName,
   className,
   variant,
}: Readonly<{
   product: LocalCartProduct & {
      isAvailable: boolean
      isFastDelivery?: boolean
      stock: number
      warrantyLabel?: string
   }
   sellerName: string
   className?: string
   variant?: LocalCartVariant | null
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.cart)
   const pdpT = useTranslations(MESSAGE_NAMESPACE.pdp)
   const { count, fetching, changeCount } = useAddToCart(product, variant)

   const breakdown = getPriceBreakdown(product.price, product.discount)

   /* CTA state machine, computed before render to keep the JSX flat */
   let cta: React.ReactNode
   if (product.isAvailable && product.stock > 0) {
      if (fetching) {
         cta = (
            <Button disabled className="h-11 w-full">
               <Spinner />
            </Button>
         )
      } else if (count === 0) {
         cta = (
            <Button
               className="h-11 w-full gap-2"
               onClick={() => void changeCount(1)}
            >
               <ShoppingBasketIcon className="h-5 w-5" aria-hidden="true" />
               {t('addToCart')}
            </Button>
         )
      } else {
         cta = (
            <div className="flex items-center justify-between gap-2">
               <QuantityStepper
                  quantity={count}
                  onChange={(next) => {
                     void changeCount(next > count ? 1 : -1)
                  }}
                  max={Math.max(1, product.stock)}
                  decreaseLabel={t('decreaseQty')}
                  increaseLabel={t('increaseQty')}
               />
               <Link
                  href="/cart"
                  className="inline-flex h-10 items-center rounded-lg bg-digikala px-4 text-xs font-bold text-digikala-foreground transition hover:bg-crimson"
               >
                  {runtimeT('textLine110')}
               </Link>
            </div>
         )
      }
   } else {
      cta = (
         <Button disabled className="h-11 w-full">
            {runtimeT('textLine118')}
         </Button>
      )
   }

   return (
      <aside
         className={cn(
            'flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm lg:sticky lg:top-24',
            className
         )}
         aria-label={runtimeT('aria_labelLine130')}
      >
         <div className="flex items-center justify-between gap-2 border-b border-border pb-3 text-2xs text-muted-foreground">
            <span>
               {runtimeT('textLine133')}{' '}
               <span className="font-semibold text-foreground">
                  {sellerName}
               </span>
            </span>
            <Link
               href="/terms"
               className="inline-flex items-center gap-1 text-muted-foreground hover:underline"
            >
               <FileTextIcon className="h-4 w-4" aria-hidden="true" />
               {pdpT(POLICY_TERMS)}
            </Link>
         </div>

         <DeliveryTag isFastDelivery={product.isFastDelivery} variant="row" />

         <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex items-center gap-2">
               {breakdown.discountPercent > 0 ? (
                  <DiscountBadge percent={breakdown.discountPercent} />
               ) : null}
               <PriceTag
                  price={breakdown.price}
                  discount={breakdown.discount}
                  size="lg"
               />
            </div>
         </div>

         {cta}
         {product.isAvailable &&
         product.stock > 0 &&
         product.stock <= PRODUCT_IS_AVAILABLE_PROD_5 ? (
            <p className="text-2xs font-semibold text-crimson">
               {runtimeT('textLine165')}
               {new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                  product.stock
               )}
               {runtimeT('textLine166')}
            </p>
         ) : null}
      </aside>
   )
}
