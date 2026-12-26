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
 * One composed caption panel for the active slide: badge, the visible
 * headline, the slide's own label/subtitle and its CTA together on a glass
 * surface — never a lone caption floating over the artwork, and the H1 is
 * rendered once, not per slide.
 */
function HeroCaption({
   banner,
   headline,
   badge,
   ctaLabel,
}: Readonly<{
   banner: HeroBanner
   headline?: string
   badge?: string
   ctaLabel?: string | null
}>) {
   const active = banner
   return (
      <div className="pointer-events-none absolute inset-x-4 bottom-14 flex flex-col items-start gap-2 rounded-3xl bg-black/50 px-5 py-4 text-white shadow-lift backdrop-blur-md sm:inset-x-6 md:inset-x-auto md:bottom-10 md:start-16 md:max-w-xl md:gap-2.5 md:px-7 md:py-6">
         {badge ? (
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-2xs font-black text-white md:text-xs">
               {badge}
            </span>
         ) : null}
         {headline ? (
            <h1 className="text-2xl font-black leading-9 md:text-4xl md:leading-tight">
               {headline}
            </h1>
         ) : null}
         <p
            className={
               headline
                  ? 'text-sm font-bold leading-6 text-white md:text-base'
                  : 'text-xl font-black leading-8 md:text-3xl md:leading-10'
            }
         >
            {active.label}
         </p>
         {active.subtitle ? (
            <p className="line-clamp-2 max-w-xl text-xs leading-6 text-white md:text-sm md:leading-7">
               {active.subtitle}
            </p>
         ) : null}
         {ctaLabel ? (
            <Link
               href={active.href}
               aria-label={`${ctaLabel}: ${active.label}`}
               className="pointer-events-auto mt-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-digikala px-5 text-xs font-black text-digikala-foreground shadow-lift transition hover:bg-crimson md:text-sm"
            >
               {ctaLabel}
               <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
         ) : null}
      </div>
   )
}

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
   headline,
   badge,
   defaultCtaLabel,
   pauseLabel = runtimeT('messageLine46'),
   playLabel = runtimeT('messageLine47'),
}: Readonly<{
   banners: HeroBanner[]
   ariaLabel: string
   previousLabel: string
   nextLabel: string
   className?: string
   /** Visible page headline composed into the caption panel (home only). */
   headline?: string
   badge?: string
   /** CTA shown when a banner carries no label of its own. */
   defaultCtaLabel?: string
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

   const active = banners[selected] ?? banners[0]
   const ctaLabel = active.ctaLabel || defaultCtaLabel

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
                     className="group relative block aspect-wide min-h-80 min-w-0 shrink-0 grow-0 basis-full overflow-hidden bg-secondary sm:aspect-ultrawide md:min-h-80 xl:aspect-superwide"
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
                  </Link>
               ))}
            </div>
         </div>

         <HeroCaption
            banner={active}
            headline={headline}
            badge={badge}
            ctaLabel={ctaLabel}
         />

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
                     className="absolute end-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75"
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
               <div className="absolute bottom-4 end-5 flex items-center gap-0.5 md:bottom-6 md:end-8 rounded-full bg-black/35 px-2 py-1 backdrop-blur">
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
