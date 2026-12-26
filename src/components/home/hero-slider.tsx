'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { HeroBanner } from '@/types/home'
import Autoplay from 'embla-carousel-autoplay'
import useEmblaCarousel from 'embla-carousel-react'
import {
   ArrowLeftIcon,
   ChevronLeftIcon,
   ChevronRightIcon,
   PauseIcon,
   PlayIcon,
} from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import Link from 'next/link'
import {
   useCallback,
   useEffect,
   useRef,
   useState,
   useSyncExternalStore,
} from 'react'

import { BannerImage } from './banner-image'

const CHANGE = 'change' as const
const STRING_DIRECTION_RTL_LOOP = 'rtl' as const
const SELECT = 'select' as const
const DATA_ROTATION_CONTROL = '[data-rotation-control]' as const
const MOUSEENTER = 'mouseenter' as const
const FOCUSIN = 'focusin' as const
const POINTERDOWN = 'pointerdown' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_home_hero_slider' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const motionQuery = '(prefers-reduced-motion: reduce)'
function subscribeMotion(onChange: () => void) {
   const media = globalThis.matchMedia(motionQuery)
   media.addEventListener(CHANGE, onChange)
   return () => {
      media.removeEventListener(CHANGE, onChange)
   }
}
const reducedMotionSnapshot = () => globalThis.matchMedia(motionQuery).matches
const serverMotionSnapshot = () => true

/**
 * Hero slider fed by the admin-managed `Banner` table. Autoplays every 5s and
 * pauses on hover, focus and touch. Renders nothing when there are no banners.
 */
export function HeroSlider({
   banners,
   ariaLabel,
   previousLabel,
   nextLabel,
   className,
   pauseLabel = runtimeT('messageLine46'),
   playLabel = runtimeT('messageLine47'),
}: Readonly<{
   banners: HeroBanner[]
   ariaLabel: string
   previousLabel: string
   nextLabel: string
   className?: string
   pauseLabel?: string
   playLabel?: string
}>) {
   /* Created once via lazy state so the plugins array identity is stable and no ref is read during render */
   const [autoplay] = useState(() =>
      Autoplay({
         delay: 5000,
         playOnInit: false,
         stopOnMouseEnter: true,
         stopOnFocusIn: true,
         stopOnInteraction: true,
      })
   )
   const [emblaRef, emblaApi] = useEmblaCarousel(
      { direction: STRING_DIRECTION_RTL_LOOP, loop: banners.length > 1 },
      [autoplay]
   )
   const [selected, setSelected] = useState(0)
   const [paused, setPaused] = useState(false)
   const regionRef = useRef<HTMLElement>(null)
   const reducedMotion = useSyncExternalStore(
      subscribeMotion,
      reducedMotionSnapshot,
      serverMotionSnapshot
   )
   const rotating = !paused && !reducedMotion && banners.length > 1

   useEffect(() => {
      if (!emblaApi) return
      if (rotating) autoplay.play()
      else autoplay.stop()
      return () => {
         autoplay.stop()
      }
   }, [autoplay, emblaApi, rotating])

   useEffect(() => {
      function onSelect() {
         setSelected(emblaApi?.selectedScrollSnap() ?? 0)
      }
      emblaApi?.on(SELECT, onSelect)
      onSelect()
      return () => {
         emblaApi?.off(SELECT, onSelect)
      }
   }, [emblaApi])

   useEffect(() => {
      const region = regionRef.current
      if (!region) return
      const pause = () => {
         setPaused(true)
      }
      const pauseInteraction = (event: Event) => {
         if (
            event.target instanceof Element &&
            event.target.closest(DATA_ROTATION_CONTROL)
         )
            return
         pause()
      }
      region.addEventListener(MOUSEENTER, pause)
      region.addEventListener(FOCUSIN, pauseInteraction)
      region.addEventListener(POINTERDOWN, pauseInteraction)
      return () => {
         region.removeEventListener(MOUSEENTER, pause)
         region.removeEventListener(FOCUSIN, pauseInteraction)
         region.removeEventListener(POINTERDOWN, pauseInteraction)
      }
   }, [banners.length])

   const scrollTo = useCallback(
      (index: number) => {
         setPaused(true)
         emblaApi?.scrollTo(index, reducedMotion)
      },
      [emblaApi, reducedMotion]
   )

   if (banners.length === 0) return null

   return (
      <section
         aria-label={ariaLabel}
         className={cn('relative', className)}
         ref={regionRef}
      >
         <div
            className="overflow-hidden rounded-3xl shadow-lift ring-1 ring-border"
            ref={emblaRef}
         >
            <div className="flex touch-pan-y">
               {banners.map((banner, index) => (
                  <Link
                     key={banner.id}
                     href={banner.href}
                     aria-label={banner.label}
                     className="group relative block aspect-wide min-h-48 min-w-0 shrink-0 grow-0 basis-full overflow-hidden bg-secondary sm:aspect-ultrawide md:min-h-80 xl:aspect-superwide"
                  >
                     <BannerImage
                        image={banner.image}
                        mobileImage={banner.mobileImage}
                        label={banner.label}
                        altText={banner.altText}
                        eager={index === 0}
                        sizes="(min-width: 1536px) 1400px, 100vw"
                        className="object-cover transition-transform duration-700 motion-safe:group-hover:scale-105"
                     />
                     <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
                     />
                     <span className="absolute inset-x-5 bottom-5 flex max-w-2xl flex-col items-start gap-2 text-white drop-shadow md:inset-x-10 md:bottom-9 md:gap-2.5">
                        <span className="text-xl font-black leading-8 md:text-3xl md:leading-10">
                           {banner.label}
                        </span>
                        {banner.subtitle ? (
                           <span className="line-clamp-2 max-w-xl text-xs leading-6 text-white md:text-base md:leading-7">
                              {banner.subtitle}
                           </span>
                        ) : null}
                        {banner.ctaLabel ? (
                           <span className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-digikala px-5 text-xs font-black text-digikala-foreground shadow-lift transition group-hover:bg-crimson md:text-sm">
                              {banner.ctaLabel}
                              <ArrowLeftIcon
                                 className="h-4 w-4"
                                 aria-hidden="true"
                              />
                           </span>
                        ) : null}
                     </span>
                  </Link>
               ))}
            </div>
         </div>

         {banners.length > 1 ? (
            <>
               {reducedMotion ? null : (
                  <ButtonBase
                     type="button"
                     data-rotation-control
                     aria-label={rotating ? pauseLabel : playLabel}
                     onClick={() => {
                        setPaused((value) => !value)
                     }}
                     className="absolute start-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75"
                  >
                     {rotating ? (
                        <PauseIcon className="h-5 w-5" aria-hidden="true" />
                     ) : (
                        <PlayIcon className="h-5 w-5" aria-hidden="true" />
                     )}
                  </ButtonBase>
               )}
               <ButtonBase
                  type="button"
                  aria-label={nextLabel}
                  onClick={() => {
                     setPaused(true)
                     emblaApi?.scrollNext(reducedMotion)
                  }}
                  className="absolute start-4 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 text-foreground shadow-lift backdrop-blur transition hover:text-digikala md:inline-flex"
               >
                  <ChevronRightIcon className="h-6 w-6" aria-hidden="true" />
               </ButtonBase>
               <ButtonBase
                  type="button"
                  aria-label={previousLabel}
                  onClick={() => {
                     setPaused(true)
                     emblaApi?.scrollPrev(reducedMotion)
                  }}
                  className="absolute end-4 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 text-foreground shadow-lift backdrop-blur transition hover:text-digikala md:inline-flex"
               >
                  <ChevronLeftIcon className="h-6 w-6" aria-hidden="true" />
               </ButtonBase>
               <div className="absolute end-4 top-4 flex items-center gap-0.5 rounded-full bg-black/35 px-2 py-1 backdrop-blur">
                  {banners.map((banner, index) => {
                     const formatIndex1BannersLengthLine234 = () => {
                        const formatted =
                           `${index + 1} / ${banners.length}` as const
                        return formatted
                     }
                     return (
                        <ButtonBase
                           key={banner.id}
                           type="button"
                           aria-label={formatIndex1BannersLengthLine234()}
                           aria-current={selected === index}
                           onClick={() => {
                              scrollTo(index)
                           }}
                           className="flex h-6 min-w-6 items-center justify-center rounded-full"
                        >
                           <span
                              aria-hidden="true"
                              className={cn(
                                 'h-1.5 rounded-full bg-white/60 transition-all',
                                 selected === index ? 'w-7 bg-white' : 'w-1.5'
                              )}
                           />
                        </ButtonBase>
                     )
                  })}
               </div>
            </>
         ) : null}
      </section>
   )
}
