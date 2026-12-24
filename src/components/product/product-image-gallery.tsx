'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { Modal } from '@/components/ui/modal'
import { preferredScrollBehavior } from '@/lib/motion'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeftIcon, ChevronRightIcon, ZoomInIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'

import { useVariantImage } from './variant-image-context'

const CAROUSEL_DIRECTION = 'rtl'
const INITIAL_ZOOM_ORIGIN = '50% 50%'
const CAROUSEL_SELECT_EVENT = 'select'
const CAROUSEL_REINITIALIZE_EVENT = 'reInit'
const SCROLL_BEHAVIOR_AUTO = 'auto'
const PERCENT_SCALE = 100
const IMAGE_ALT_KEY = 'imageAlt'
const POSITION_SEPARATOR_KEY = 'positionSeparator'
const ZOOM_LABEL_KEY = 'messageLine177'
const NEXT_LABEL_KEY = 'messageLine264'
const PREVIOUS_LABEL_KEY = 'messageLine279'
const IMAGE_GALLERY_NAMESPACE =
   'hardcodeMigration.components_product_product_image_gallery'
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: IMAGE_GALLERY_NAMESPACE,
})
const faDigits = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
   useGrouping: false,
})
function galleryImageKey(src: string, index: number) {
   const key = `${src}-${index}`
   return key
}
function galleryThumbnailKey(src: string, index: number) {
   const key = `${src}-thumb-${index}`
   return key
}
function zoomOrigin(x: number, y: number) {
   const origin = `${x}% ${y}%`
   return origin
}

/**
 * PDP gallery: Embla main track (swipe on mobile) + thumbnail rail; hover
 * zoom on fine pointers; click/Enter opens a fullscreen lightbox with arrow
 * navigation and Escape. Images come from the product record — no placeholders.
 */
export function ProductImageGallery({
   images,
   alt,
   counterLabel,
   zoomLabel,
   previousLabel,
   nextLabel,
   emptyLabel,
   className,
}: Readonly<{
   images: string[]
   alt: string
   /** Accessible name for the "N of M" counter (role=status live region). */
   counterLabel?: string
   zoomLabel?: string
   previousLabel?: string
   nextLabel?: string
   emptyLabel: string
   className?: string
}>) {
   /* The variant the shopper picked, if any. Its photo is shown first, which
      is what makes «مشکی» show the black unit — the alternative was leaving
      the gallery on the product's own cover while the buy box sold something
      else. Prepending keeps the carousel, the thumbnail rail and the lightbox
      working on a single array, so nothing downstream needs to know. */
   const { image: variantImage } = useVariantImage()
   const shownImages = useMemo(() => {
      if (!variantImage) return images
      /* A variant image that is already in the gallery must not appear twice. */
      return images.includes(variantImage) ? images : [variantImage, ...images]
   }, [variantImage, images])

   const [emblaRef, emblaApi] = useEmblaCarousel({
      direction: CAROUSEL_DIRECTION,
      loop: shownImages.length > 1,
   })
   const [selected, setSelected] = useState(0)
   const thumbnailRefs = useRef<(HTMLButtonElement | null)[]>([])
   const selectedIndex = Math.min(selected, Math.max(0, shownImages.length - 1))
   const [lightboxOpen, setLightboxOpen] = useState(false)
   const [zooming, setZooming] = useState(false)
   const [origin, setOrigin] = useState<string>(INITIAL_ZOOM_ORIGIN)

   useEffect(() => {
      function onSelect() {
         setSelected(emblaApi?.selectedScrollSnap() ?? 0)
      }
      emblaApi?.on(CAROUSEL_SELECT_EVENT, onSelect)
      emblaApi?.on(CAROUSEL_REINITIALIZE_EVENT, onSelect)
      onSelect()
      return () => {
         emblaApi?.off(CAROUSEL_SELECT_EVENT, onSelect)
         emblaApi?.off(CAROUSEL_REINITIALIZE_EVENT, onSelect)
      }
   }, [emblaApi])

   useEffect(() => {
      if (!variantImage) return
      // Select an existing variant photo too, not just newly prepended artwork.
      emblaApi?.scrollTo(Math.max(0, shownImages.indexOf(variantImage)), true)
   }, [emblaApi, variantImage, shownImages])

   const scrollTo = useCallback(
      (index: number) => {
         emblaApi?.scrollTo(
            index,
            preferredScrollBehavior() === SCROLL_BEHAVIOR_AUTO
         )
      },
      [emblaApi]
   )

   if (shownImages.length === 0) {
      return (
         <div
            className={cn(
               'flex h-80 items-center justify-center rounded-2xl border border-dashed border-border bg-secondary text-sm text-muted-foreground',
               className
            )}
         >
            {emptyLabel}
         </div>
      )
   }

   const current = shownImages[selectedIndex]

   return (
      <div className={cn('flex flex-col gap-3', className)}>
         <div className="relative overflow-hidden rounded-2xl border border-border bg-secondary">
            <div
               ref={emblaRef}
               className="overflow-hidden"
               role="region"
               aria-label={alt}
            >
               <div className="flex touch-pan-y">
                  {shownImages.map((src, index) => (
                     <ButtonBase
                        key={galleryImageKey(src, index)}
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        onClick={() => {
                           setLightboxOpen(true)
                        }}
                        onMouseMove={(event) => {
                           const rect =
                              event.currentTarget.getBoundingClientRect()
                           const x =
                              ((event.clientX - rect.left) / rect.width) *
                              PERCENT_SCALE
                           const y =
                              ((event.clientY - rect.top) / rect.height) *
                              PERCENT_SCALE
                           setOrigin(zoomOrigin(x, y))
                        }}
                        onMouseEnter={() => {
                           setZooming(true)
                        }}
                        onMouseLeave={() => {
                           setZooming(false)
                        }}
                        className="relative aspect-square min-h-72 shrink-0 grow-0 basis-full cursor-zoom-in outline-none"
                     >
                        <Image
                           src={src}
                           alt={runtimeT(IMAGE_ALT_KEY, {
                              name: alt,
                              index: faDigits.format(index + 1),
                           })}
                           fill
                           priority={index === 0}
                           sizes="(min-width: 1024px) 35vw, 100vw"
                           className={cn(
                              'object-contain p-4 transition-transform duration-150',
                              zooming &&
                                 index === selectedIndex &&
                                 'motion-safe:scale-175 origin-(--zoom-origin)'
                           )}
                           style={
                              zooming && index === selectedIndex
                                 ? ({
                                      '--zoom-origin': origin,
                                   } as CSSProperties)
                                 : undefined
                           }
                        />
                     </ButtonBase>
                  ))}
               </div>
            </div>
            <span
               role="status"
               aria-label={counterLabel}
               className="pointer-events-none absolute bottom-3 end-3 rounded-full bg-black/55 px-2 py-0.5 text-2xs tabular-nums text-white"
            >
               {faDigits.format(selectedIndex + 1)}
               {runtimeT(POSITION_SEPARATOR_KEY)}
               {faDigits.format(shownImages.length)}
            </span>
            <ButtonBase
               type="button"
               aria-label={zoomLabel ?? runtimeT(ZOOM_LABEL_KEY)}
               onClick={() => {
                  setLightboxOpen(true)
               }}
               className="absolute bottom-3 start-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/70"
            >
               <ZoomInIcon className="h-5 w-5" aria-hidden="true" />
            </ButtonBase>
         </div>

         {shownImages.length > 1 ? (
            <div
               className="flex gap-2 overflow-x-auto pb-1"
               role="group"
               aria-label={alt}
            >
               {shownImages.map((src, index) => {
                  const active = index === selectedIndex
                  return (
                     <ButtonBase
                        key={galleryThumbnailKey(src, index)}
                        type="button"
                        aria-pressed={active}
                        tabIndex={active ? 0 : -1}
                        ref={(node) => {
                           thumbnailRefs.current[index] = node
                        }}
                        onKeyDown={(event) => {
                           const targets: Partial<Record<string, number>> = {
                              ArrowLeft: (index + 1) % shownImages.length,
                              ArrowRight:
                                 (index - 1 + shownImages.length) %
                                 shownImages.length,
                              Home: 0,
                              End: shownImages.length - 1,
                           }
                           const target = targets[event.key]
                           if (target === undefined) return
                           event.preventDefault()
                           thumbnailRefs.current[target]?.focus()
                           scrollTo(target)
                        }}
                        aria-label={faDigits.format(index + 1)}
                        onClick={() => {
                           scrollTo(index)
                        }}
                        className={cn(
                           'relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-secondary transition md:h-20 md:w-20',
                           active
                              ? 'border-digikala ring-1 ring-digikala'
                              : 'border-border hover:border-digikala/50'
                        )}
                     >
                        <Image
                           src={src}
                           alt=""
                           fill
                           sizes="80px"
                           className="object-contain p-1"
                        />
                     </ButtonBase>
                  )
               })}
            </div>
         ) : null}

         <Modal
            isOpen={lightboxOpen}
            onClose={() => {
               setLightboxOpen(false)
            }}
            size="fullscreen"
            hideChrome
            title={alt}
         >
            <div className="relative flex h-full w-full items-center justify-center p-6">
               <Image
                  src={current}
                  alt={alt}
                  fill
                  sizes="100vw"
                  className="object-contain p-6"
               />
               {shownImages.length > 1 ? (
                  <>
                     <ButtonBase
                        type="button"
                        aria-label={nextLabel ?? runtimeT(NEXT_LABEL_KEY)}
                        onClick={() => {
                           emblaApi?.scrollNext(
                              preferredScrollBehavior() === SCROLL_BEHAVIOR_AUTO
                           )
                        }}
                        className="absolute start-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
                     >
                        <ChevronRightIcon
                           className="h-6 w-6"
                           aria-hidden="true"
                        />
                     </ButtonBase>
                     <ButtonBase
                        type="button"
                        aria-label={
                           previousLabel ?? runtimeT(PREVIOUS_LABEL_KEY)
                        }
                        onClick={() => {
                           emblaApi?.scrollPrev(
                              preferredScrollBehavior() === SCROLL_BEHAVIOR_AUTO
                           )
                        }}
                        className="absolute end-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
                     >
                        <ChevronLeftIcon
                           className="h-6 w-6"
                           aria-hidden="true"
                        />
                     </ButtonBase>
                  </>
               ) : null}
            </div>
         </Modal>
      </div>
   )
}
