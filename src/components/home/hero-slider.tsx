'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { HeroBanner } from '@/types/home'
import Autoplay from 'embla-carousel-autoplay'
import useEmblaCarousel from 'embla-carousel-react'
import {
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
            className="overflow-hidden rounded-2xl md:rounded-3xl"
            ref={emblaRef}
         >
            <div className="flex touch-pan-y">
               {banners.map((banner, index) => (
                  <Link
                     key={banner.id}
                     href={banner.href}
                     aria-label={banner.label}
                     className="relative block aspect-video min-h-36 min-w-0 shrink-0 grow-0 basis-full overflow-hidden bg-secondary sm:aspect-ultrawide md:min-h-64 lg:aspect-superwide"
                  >
                     <BannerImage
                        image={banner.image}
                        mobileImage={banner.mobileImage}
                        label={banner.label}
                        altText={banner.altText}
                        eager={index === 0}
                        sizes="(min-width: 1536px) 1400px, 100vw"
                        className="object-cover"
                     />
                     <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                     />
                     <span className="absolute inset-x-4 bottom-3 flex flex-col items-start gap-1.5 text-white drop-shadow md:inset-x-8 md:bottom-6">
                        <span className="text-sm font-bold md:text-2xl">
                           {banner.label}
                        </span>
                        {banner.subtitle ? (
                           <span className="max-w-xl text-xs leading-6 text-white/90 md:text-base">
                              {banner.subtitle}
                           </span>
                        ) : null}
                        {banner.ctaLabel ? (
                           <span className="mt-1 inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground md:text-sm">
                              {banner.ctaLabel}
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
                     className="absolute start-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/75"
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
                  className="absolute start-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white transition hover:bg-black/55 md:inline-flex"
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
                  className="absolute end-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white transition hover:bg-black/55 md:inline-flex"
               >
                  <ChevronLeftIcon className="h-6 w-6" aria-hidden="true" />
               </ButtonBase>
               <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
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
                           className={cn(
                              'h-1.5 rounded-full bg-white/50 transition-all',
                              selected === index ? 'w-6 bg-white' : 'w-1.5'
                           )}
                        />
                     )
                  })}
               </div>
            </>
         ) : null}
      </section>
   )
}
