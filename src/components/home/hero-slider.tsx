'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { cn } from '@/lib/utils'
import type { HeroBanner } from '@/types/home'
import Autoplay from 'embla-carousel-autoplay'
import useEmblaCarousel from 'embla-carousel-react'
import {
   ChevronLeftIcon,
   ChevronRightIcon,
   PauseIcon,
   PlayIcon,
} from 'lucide-react'
import Link from 'next/link'
import {
   useCallback,
   useEffect,
   useRef,
   useState,
   useSyncExternalStore,
} from 'react'

import { BannerImage } from './banner-image'

const motionQuery = '(prefers-reduced-motion: reduce)'
function subscribeMotion(onChange: () => void) {
   const media = globalThis.matchMedia(motionQuery)
   media.addEventListener('change', onChange)
   return () => {
      media.removeEventListener('change', onChange)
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
   pauseLabel = 'توقف پخش خودکار بنرها',
   playLabel = 'شروع پخش خودکار بنرها',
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
      { direction: 'rtl', loop: banners.length > 1 },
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
      emblaApi?.on('select', onSelect)
      onSelect()
      return () => {
         emblaApi?.off('select', onSelect)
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
            event.target.closest('[data-rotation-control]')
         )
            return
         pause()
      }
      region.addEventListener('mouseenter', pause)
      region.addEventListener('focusin', pauseInteraction)
      region.addEventListener('pointerdown', pauseInteraction)
      return () => {
         region.removeEventListener('mouseenter', pause)
         region.removeEventListener('focusin', pauseInteraction)
         region.removeEventListener('pointerdown', pauseInteraction)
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
                        eager={index === 0}
                        sizes="(min-width: 1536px) 1400px, 100vw"
                        className="object-cover"
                     />
                     <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                     />
                     <span className="absolute inset-x-4 bottom-3 text-sm font-bold text-white drop-shadow md:inset-x-8 md:bottom-6 md:text-2xl">
                        {banner.label}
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
                  {banners.map((banner, index) => (
                     <ButtonBase
                        key={banner.id}
                        type="button"
                        aria-label={`${index + 1} / ${banners.length}`}
                        aria-current={selected === index}
                        onClick={() => {
                           scrollTo(index)
                        }}
                        className={cn(
                           'h-1.5 rounded-full bg-white/50 transition-all',
                           selected === index ? 'w-6 bg-white' : 'w-1.5'
                        )}
                     />
                  ))}
               </div>
            </>
         ) : null}
      </section>
   )
}
