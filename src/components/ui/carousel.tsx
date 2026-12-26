'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { preferredScrollBehavior } from '@/lib/motion'
import { cn } from '@/lib/utils'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useState } from 'react'

const CAROUSEL_NAMESPACE = 'carousel'
const CAROUSEL_OPTIONS = {
   direction: 'rtl',
   align: 'start',
   containScroll: 'trimSnaps',
} as const
const EMBLA_SELECT_EVENT = 'select'
const EMBLA_REINIT_EVENT = 'reInit'
const AUTO_SCROLL_BEHAVIOR = 'auto'

/**
 * Generic horizontal carousel (Embla). Slides laid out in RTL; arrow buttons
 * appear on ≥md screens and respect the current scroll bounds. Children are
 * the slides — each wrapper gets `itemClassName` for its width.
 */
export function Carousel({
   children,
   itemClassName,
   ariaLabel,
   previousLabel,
   nextLabel,
   options,
   className,
   viewportClassName,
   edgeFade = false,
}: Readonly<{
   children: React.ReactNode
   /** Width of each slide, e.g. `basis-2/3 sm:basis-1/3 lg:basis-1/6`. */
   itemClassName?: string
   ariaLabel?: string
   previousLabel?: string
   nextLabel?: string
   options?: NonNullable<Parameters<typeof useEmblaCarousel>[0]>
   className?: string
   viewportClassName?: string
   /** Fade the clipped edge(s) toward the page ground as a scroll cue. */
   edgeFade?: boolean
}>) {
   const t = useTranslations(CAROUSEL_NAMESPACE)
   const [emblaRef, emblaApi] = useEmblaCarousel({
      ...CAROUSEL_OPTIONS,
      ...options,
   })
   const [canScrollPrev, setCanScrollPrev] = useState(false)
   const [canScrollNext, setCanScrollNext] = useState(false)

   const updateButtons = useCallback(() => {
      /* v8 ignore next -- only invoked while emblaApi is set (the effect guards) */
      if (!emblaApi) return
      /* In RTL Embla still reports prev/next in document order. */
      setCanScrollPrev(emblaApi.canScrollPrev())
      setCanScrollNext(emblaApi.canScrollNext())
   }, [emblaApi])

   useEffect(() => {
      if (!emblaApi) return
      /* Initial sync is deferred a macrotask so mount never setStates synchronously */
      const immediate = globalThis.setTimeout(updateButtons, 0)
      emblaApi.on(EMBLA_SELECT_EVENT, updateButtons)
      emblaApi.on(EMBLA_REINIT_EVENT, updateButtons)
      return () => {
         globalThis.clearTimeout(immediate)
         emblaApi.off(EMBLA_SELECT_EVENT, updateButtons)
         emblaApi.off(EMBLA_REINIT_EVENT, updateButtons)
      }
   }, [emblaApi, updateButtons])

   const items = Array.isArray(children) ? children : [children]

   return (
      <div
         className={cn('relative', className)}
         role="group"
         aria-roledescription="carousel"
         aria-label={ariaLabel}
      >
         <div
            className={cn('overflow-hidden', viewportClassName)}
            ref={emblaRef}
         >
            <div className="flex touch-pan-y gap-3">
               {items.map((child, index) => (
                  <div
                     key={index}
                     role="group"
                     aria-roledescription="slide"
                     aria-label={t('slidePosition', {
                        index: String(index + 1),
                        total: String(items.length),
                     })}
                     className={cn('min-w-0 shrink-0 grow-0', itemClassName)}
                  >
                     {child}
                  </div>
               ))}
            </div>
         </div>
         {edgeFade && canScrollNext ? (
            <span
               aria-hidden="true"
               data-carousel-fade="next"
               className="pointer-events-none absolute inset-y-0 end-0 z-10 w-14 bg-gradient-to-r from-background via-background/50 to-transparent"
            />
         ) : null}
         {edgeFade && canScrollPrev ? (
            <span
               aria-hidden="true"
               data-carousel-fade="previous"
               className="pointer-events-none absolute inset-y-0 start-0 z-10 w-14 bg-gradient-to-l from-background via-background/50 to-transparent"
            />
         ) : null}
         <ButtonBase
            type="button"
            aria-label={previousLabel ?? t('previous')}
            disabled={!canScrollPrev}
            onClick={() =>
               emblaApi?.scrollPrev(
                  preferredScrollBehavior() === AUTO_SCROLL_BEHAVIOR
               )
            }
            className="absolute -end-4 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition hover:border-digikala hover:text-digikala disabled:pointer-events-none disabled:opacity-0 md:inline-flex"
         >
            <ChevronRightIcon className="h-5 w-5" aria-hidden="true" />
         </ButtonBase>
         <ButtonBase
            type="button"
            aria-label={nextLabel ?? t('next')}
            disabled={!canScrollNext}
            onClick={() =>
               emblaApi?.scrollNext(
                  preferredScrollBehavior() === AUTO_SCROLL_BEHAVIOR
               )
            }
            className="absolute -start-4 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition hover:border-digikala hover:text-digikala disabled:pointer-events-none disabled:opacity-0 md:inline-flex"
         >
            <ChevronLeftIcon className="h-5 w-5" aria-hidden="true" />
         </ButtonBase>
      </div>
   )
}
