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
   subtitle,
   endsInLabel,
   seeAllHref,
   seeAllLabel,
   soldLabel,
   className,
}: Readonly<{
   offers: AmazingOffer[]
   endsAt?: string
   title: string
   /** Admin section description; shown when there is no countdown line. */
   subtitle?: string
   endsInLabel: string
   seeAllHref: string
   seeAllLabel: string
   soldLabel: string
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   const cardT = useTranslations(MESSAGE_NAMESPACE.productCard)
   if (offers.length === 0) return null

   /* The countdown line wins the slot under the title; the admin subtitle
      only shows when no real campaign deadline is running. */
   const headerNote = endsAt ? endsInLabel : subtitle

   return (
      <section
         id="amazing-offers"
         aria-label={title}
         className={cn(
            'overflow-hidden rounded-3xl bg-offer-gradient p-4 shadow-lift ring-1 ring-border md:p-6',
            className
         )}
      >
         <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-1 md:mb-5">
            <div className="flex items-center gap-3">
               <span
                  aria-hidden="true"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-card"
               >
                  <ZapIcon className="h-6 w-6 fill-digikala text-digikala" />
               </span>
               <div>
                  <h2 className="text-lg font-black leading-7 text-white md:text-2xl md:leading-9">
                     {title}
                  </h2>
                  {headerNote ? (
                     <p className="max-w-xl text-xs leading-6 text-white md:text-sm">
                        {headerNote}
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
               className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-xs font-black text-brand-ink shadow-card transition hover:bg-white/90 md:text-sm"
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
            itemClassName="basis-2/5 sm:basis-1/4 lg:basis-1/5 xl:basis-1/6"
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
                     className="flex h-full flex-col gap-2 rounded-2xl bg-card p-2.5 shadow-card transition motion-safe:hover:-translate-y-0.5 hover:shadow-lift"
                  >
                     <span className="relative block aspect-square overflow-hidden rounded-xl bg-secondary">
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
                     <span className="line-clamp-2 min-h-10 text-xs font-semibold leading-5 text-foreground md:text-sm">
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
                              className="h-2 flex-1 overflow-hidden rounded-full bg-digikala-soft"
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
