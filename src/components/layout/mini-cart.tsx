import { productPath } from '@/lib/product-url'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { MiniCartData } from '@/types/cart'
import { ArrowLeftIcon, ShoppingBasketIcon, TruckIcon } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

const TRIPLE_COUNT = 3

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_layout_mini_cart' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const toman = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

const faCount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * The hover popover behind the desktop cart button: up to three lines, the
 * payable subtotal and the two CTAs. Purely presentational — data comes from
 * `buildMiniCart` in the button's parent.
 */
export function MiniCart({
   data,
   freeShippingNote,
   viewCartLabel,
   checkoutLabel,
   emptyLabel,
   className,
}: Readonly<{
   data: MiniCartData
   freeShippingNote: string
   viewCartLabel: string
   checkoutLabel: string
   emptyLabel: string
   className?: string
}>) {
   return (
      <div
         className={cn(
            'w-80 rounded-2xl border border-border bg-popover p-3 shadow-2xl',
            className
         )}
         aria-label={viewCartLabel}
      >
         {data.lines.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
               <ShoppingBasketIcon
                  className="h-10 w-10 text-muted-foreground/40"
                  aria-hidden="true"
               />
               <p className="text-xs text-muted-foreground">{emptyLabel}</p>
            </div>
         ) : (
            <>
               <ul className="flex flex-col divide-y divide-border">
                  {data.lines.slice(0, TRIPLE_COUNT).map((line) => (
                     <li
                        key={line.productId}
                        className="flex items-center gap-2 py-2"
                     >
                        <Link
                           href={productPath(
                              line.productId,
                              line.productTitle ?? line.title
                           )}
                           className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-secondary"
                        >
                           {line.image ? (
                              <Image
                                 src={line.image}
                                 alt={line.title}
                                 fill
                                 sizes="64px"
                                 className="object-contain p-1"
                              />
                           ) : null}
                        </Link>
                        <div className="min-w-0 flex-1">
                           <Link
                              href={productPath(
                                 line.productId,
                                 line.productTitle ?? line.title
                              )}
                              className="line-clamp-2 text-2xs font-medium leading-4 text-foreground hover:text-digikala"
                           >
                              {line.title}
                           </Link>
                           <div className="mt-1 flex items-center justify-between gap-1">
                              <span className="text-xs tabular-nums text-muted-foreground">
                                 {faCount.format(line.quantity)}
                                 {runtimeT('textLine80')}
                              </span>
                              <span className="text-2xs font-bold tabular-nums text-foreground">
                                 {toman.format(line.lineTotal)}
                              </span>
                           </div>
                        </div>
                     </li>
                  ))}
               </ul>
               {data.lines.length > TRIPLE_COUNT ? (
                  <p className="mt-1 text-center text-xs text-muted-foreground">
                     {runtimeT('textLine91')}
                     {faCount.format(data.lines.length - TRIPLE_COUNT)}
                     {runtimeT('textLine92')}
                  </p>
               ) : null}

               <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
                  <span className="text-2xs text-muted-foreground">
                     {runtimeT('textLine97')}
                  </span>
                  <span className="text-sm font-extrabold tabular-nums text-foreground">
                     {toman.format(data.subtotal)}
                     <span className="ms-1 text-xs font-medium text-muted-foreground">
                        {runtimeT('textLine100')}
                     </span>
                  </span>
               </div>
               <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <TruckIcon
                     className="h-3.5 w-3.5 shrink-0 text-success"
                     aria-hidden="true"
                  />
                  {freeShippingNote}
               </p>
               <div className="mt-2 grid grid-cols-2 gap-2">
                  <Link
                     href={data.cartHref}
                     className="inline-flex h-10 items-center justify-center rounded-xl border border-digikala text-xs font-bold text-digikala transition hover:bg-digikala-soft"
                  >
                     {viewCartLabel}
                  </Link>
                  <Link
                     href="/checkout"
                     className="inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-digikala text-xs font-bold text-digikala-foreground transition hover:bg-crimson"
                  >
                     {checkoutLabel}
                     <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
                  </Link>
               </div>
            </>
         )}
      </div>
   )
}
