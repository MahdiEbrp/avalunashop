'use client'

import { Spinner } from '@/components/native/icons'
import { Button } from '@/components/ui/button'
import { QuantityStepper } from '@/components/ui/quantity-stepper'
import { useAddToCart } from '@/hooks/use-add-to-cart'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { CartContextProvider } from '@/state/Cart'
import type { ProductSummary } from '@/types/product'
import { ShoppingBasketIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

/**
 * The card's buy action — a client island under the (server) card, sibling to
 * the wishlist heart, never nested inside the card's PDP link.
 *
 * Three states, one height so grid rows stay aligned:
 * - variant product → «انتخاب تنوع» goes to the PDP. Quick-adding a default
 *   variant from the listing would silently pick a size/colour for the
 *   shopper, which is exactly the mistake the variant model exists to avoid.
 * - variant-less and in stock → direct add via the same `useAddToCart` the
 *   buy box uses (guest local cart / member server cart), then a stepper.
 * - out of stock → «مشاهده محصول» to the PDP (details/notify there), never
 *   a disabled dead end.
 */
export function CardQuickAdd({
   product,
   pdpHref,
}: Readonly<{
   product: ProductSummary
   pdpHref: string
}>) {
   return (
      <CartContextProvider>
         <CardQuickAddInner product={product} pdpHref={pdpHref} />
      </CartContextProvider>
   )
}

function CardQuickAddInner({
   product,
   pdpHref,
}: Readonly<{
   product: ProductSummary
   pdpHref: string
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.productCard)
   const cartT = useTranslations(MESSAGE_NAMESPACE.cart)
   const inStock = product.isAvailable && product.stock > 0
   const hasVariants = (product.variantSummary?.count ?? 0) > 0
   /* The hook is unconditional; for variant/out-of-stock cards its count is
      simply never read into a buy action. */
   const { count, fetching, changeCount } = useAddToCart({
      id: product.id,
      title: product.title,
      description: product.description ?? null,
      price: product.price,
      discount: product.discount,
      images: product.images,
      isAvailable: product.isAvailable,
      stock: product.stock,
   })

   if (!inStock) {
      return (
         <Button asChild variant="outline" size="sm" className="h-9 w-full">
            <Link href={pdpHref}>{t('viewProduct')}</Link>
         </Button>
      )
   }

   if (hasVariants) {
      return (
         <Button asChild variant="secondary" size="sm" className="h-9 w-full">
            <Link
               href={pdpHref}
               aria-label={t('chooseVariantAria', { title: product.title })}
            >
               {t('chooseVariant')}
            </Link>
         </Button>
      )
   }

   if (fetching) {
      return (
         <Button disabled size="sm" className="h-9 w-full" aria-busy="true">
            <Spinner />
         </Button>
      )
   }

   if (count > 0) {
      return (
         <div className="flex h-9 items-center justify-center">
            <QuantityStepper
               quantity={count}
               onChange={(next) => {
                  void changeCount(next > count ? 1 : -1)
               }}
               max={Math.max(1, product.stock)}
               decreaseLabel={cartT('decreaseQty')}
               increaseLabel={cartT('increaseQty')}
               className="h-9"
            />
         </div>
      )
   }

   return (
      <Button
         size="sm"
         className="h-9 w-full gap-1.5"
         aria-label={t('quickAddAria', { title: product.title })}
         onClick={() => {
            void changeCount(1)
         }}
      >
         <ShoppingBasketIcon className="h-4 w-4" aria-hidden="true" />
         {t('quickAdd')}
      </Button>
   )
}
