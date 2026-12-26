import { DeliveryTag } from '@/components/product/delivery-tag'
import { DiscountBadge } from '@/components/product/discount-badge'
import { PriceTag } from '@/components/product/price-tag'
import { Carousel } from '@/components/ui/carousel'
import { CountdownTimer } from '@/components/ui/countdown-timer'
import { getPriceBreakdown } from '@/lib/price'
import { productPath } from '@/lib/product-url'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   STOREFRONT_MESSAGE_NAMESPACE,
   STORE_LOCALE,
   formatSoldPercentage,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import type { AmazingOffer } from '@/types/home'
import { ZapIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties } from 'react'

const VARIANT_COUNT = 'variantCount' as const

const faDigits = new Intl.NumberFormat(STORE_LOCALE)

/**
 * «پیشنهاد ویژه» — countdown is opt-in: callers must supply a real campaign
 * deadline. An ordinary discount does not imply an expiry at midnight.
 */
export function AmazingOffersSection({
   offers,
   endsAt,
   title,
   endsInLabel,
   seeAllHref,
   seeAllLabel,
   soldLabel,
   className,
}: Readonly<{
   offers: AmazingOffer[]
   endsAt?: string
   title: string
   endsInLabel: string
   seeAllHref: string
   seeAllLabel: string
   soldLabel: string
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   const cardT = useTranslations(MESSAGE_NAMESPACE.productCard)
   if (offers.length === 0) return null

   return (
      <section
         id="amazing-offers"
         aria-label={title}
         className={cn(
            'overflow-hidden rounded-2xl bg-offer-gradient p-3 shadow-md md:rounded-3xl md:p-5',
            className
         )}
      >
         <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-3">
               <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white"
               >
                  <ZapIcon className="h-6 w-6 fill-warning text-warning" />
               </span>
               <div>
                  <h2 className="text-base font-black text-white md:text-xl">
                     {title}
                  </h2>
                  {endsAt ? (
                     <p className="text-xs font-medium text-white/85">
                        {endsInLabel}
                     </p>
                  ) : null}
               </div>
               {endsAt ? (
                  <CountdownTimer
                     endsAt={endsAt}
                     ariaLabel={endsInLabel}
                     className="ms-1 hidden sm:inline-flex"
                  />
               ) : null}
            </div>
            <Link
               href={seeAllHref}
               className="rounded-lg bg-white/15 px-3 py-2 text-2xs font-bold text-white transition hover:bg-white/25 md:text-xs"
            >
               {seeAllLabel}
            </Link>
         </div>
         {endsAt ? (
            <div className="sm:hidden">
               <CountdownTimer
                  endsAt={endsAt}
                  ariaLabel={endsInLabel}
                  className="mb-2 ms-1"
               />
            </div>
         ) : null}

         <Carousel
            ariaLabel={title}
            itemClassName="basis-5/12 sm:basis-1/4 lg:basis-1/5 xl:basis-1/6"
            previousLabel={t('carouselPrevious')}
            nextLabel={t('carouselNext')}
         >
            {offers.map((offer) => {
               const breakdown = getPriceBreakdown(offer.price, offer.discount)
               /* `bg-card`, not `bg-white`: the title and price inside use
                  `text-foreground`, which is near-white in the dark theme —
                  white on white, invisible. */
               return (
                  <Link
                     key={offer.id}
                     href={productPath(offer.id, offer.title)}
                     className="flex h-full flex-col gap-2 rounded-xl bg-card p-2 transition-transform motion-safe:hover:-translate-y-0.5"
                  >
                     <span className="relative block aspect-square overflow-hidden rounded-lg bg-secondary">
                        {offer.image ? (
                           <Image
                              src={offer.image}
                              alt={offer.title}
                              fill
                              sizes="180px"
                              className="object-contain p-1.5"
                           />
                        ) : (
                           <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                              {t('noImage')}
                           </span>
                        )}
                        {breakdown.discountPercent > 0 ? (
                           <DiscountBadge
                              percent={breakdown.discountPercent}
                              className="absolute start-1 top-1"
                           />
                        ) : null}
                        {offer.isFastDelivery ? (
                           <DeliveryTag
                              isFastDelivery
                              className="absolute bottom-1 start-1"
                           />
                        ) : null}
                     </span>
                     <span className="line-clamp-2 min-h-8 text-xs font-medium leading-4 text-foreground">
                        {offer.title}
                     </span>
                     <span className="min-h-4 text-2xs text-muted-foreground">
                        {offer.variantCount
                           ? cardT(VARIANT_COUNT, {
                                count: faDigits.format(offer.variantCount),
                             })
                           : null}
                     </span>
                     <span className="mt-auto flex flex-col gap-1">
                        <PriceTag
                           price={offer.price}
                           discount={offer.discount}
                           maxFinalPrice={offer.maxFinalPrice}
                           size="sm"
                        />
                        <span className="flex items-center gap-1.5" dir="rtl">
                           <span
                              className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
                              role="progressbar"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={offer.soldPercent}
                              aria-label={soldLabel}
                           >
                              <span
                                 className="block h-full w-(--sold) rounded-full bg-digikala transition-all"
                                 style={
                                    {
                                       '--sold': formatSoldPercentage(
                                          offer.soldPercent
                                       ),
                                    } as CSSProperties
                                 }
                              />
                           </span>
                           <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                              {faDigits.format(offer.soldCount)} {soldLabel}
                           </span>
                        </span>
                     </span>
                  </Link>
               )
            })}
         </Carousel>
      </section>
   )
}
