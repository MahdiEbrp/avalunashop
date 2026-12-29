'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { Skeleton } from '@/components/ui/skeleton'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { PublicStory } from '@/lib/stories'
import { cn } from '@/lib/utils'
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import {
   type CSSProperties,
   type PointerEvent as ReactPointerEvent,
   useCallback,
   useEffect,
   useRef,
   useState,
   useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'

/** How long one story stays up before the viewer advances on its own. */
const STORY_DURATION_MS = 5000
const PROGRESS_TICK_MS = 50
/** A press held longer than this is a pause, not a tap to navigate. */
const HOLD_THRESHOLD_MS = 300
/** Horizontal drag (px) that counts as a swipe between stories. */
const SWIPE_THRESHOLD_PX = 48
const SEEN_STORAGE_KEY = 'avaluna-seen-stories'
const SKELETON_COUNT = 8

/*
 * Seen stories, persisted in localStorage as an array of ids. Read through
 * useSyncExternalStore so the server snapshot is "nothing seen" (matching
 * the SSR markup) and the real set lands on hydration without an effect.
 * The cache is keyed by the raw stored string, so an external write (or a
 * test clearing storage) is picked up on the next read.
 */
const EMPTY_SEEN: ReadonlySet<string> = new Set()
let seenCacheRaw: string | null | undefined
let seenCache: ReadonlySet<string> = EMPTY_SEEN
const seenListeners = new Set<() => void>()

function readSeen(): ReadonlySet<string> {
   let raw: string | null = null
   try {
      raw = globalThis.localStorage.getItem(SEEN_STORAGE_KEY)
   } catch {
      /* Private mode: nothing is ever seen. */
      return EMPTY_SEEN
   }
   if (raw === seenCacheRaw) return seenCache
   seenCacheRaw = raw
   try {
      const parsed: unknown = raw ? JSON.parse(raw) : []
      seenCache = new Set(
         Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === 'string')
            : []
      )
   } catch {
      seenCache = EMPTY_SEEN
   }
   return seenCache
}

function subscribeSeen(onChange: () => void) {
   seenListeners.add(onChange)
   return () => {
      seenListeners.delete(onChange)
   }
}

function markSeen(id: string) {
   const current = readSeen()
   if (current.has(id)) return
   const next = new Set(current)
   next.add(id)
   seenCache = next
   seenCacheRaw = JSON.stringify([...next])
   try {
      globalThis.localStorage.setItem(SEEN_STORAGE_KEY, seenCacheRaw)
   } catch {
      /* Storage is best-effort; the in-memory set still dims the ring. */
   }
   for (const listener of seenListeners) listener()
}

const MOTION_QUERY = '(prefers-reduced-motion: reduce)'
function subscribeMotion(onChange: () => void) {
   const media = globalThis.matchMedia(MOTION_QUERY)
   media.addEventListener('change', onChange)
   return () => {
      media.removeEventListener('change', onChange)
   }
}
const reducedMotionSnapshot = () => globalThis.matchMedia(MOTION_QUERY).matches
/* Assume reduced until the client says otherwise: auto-advance must never
   start for a shopper who asked the OS to stop motion. */
const serverMotionSnapshot = () => true

/**
 * Only same-site paths and https links may become a story CTA; anything
 * else an admin pasted (javascript:, protocol-relative, plain http) simply
 * renders no button instead of a surprising destination.
 */
function safeStoryHref(linkUrl: string | null): string | null {
   const value = linkUrl?.trim()
   if (!value) return null
   if (value.startsWith('/') && !value.startsWith('//')) return value
   if (value.startsWith('https://')) return value
   return null
}

const ROW_CLASS =
   'scrollbar-none -mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 sm:-mx-5 sm:px-5 md:mx-0 md:px-0'
const ITEM_CLASS =
   'flex w-20 shrink-0 snap-start flex-col items-center gap-2 md:w-24'
const CIRCLE_CLASS = 'h-16 w-16 md:h-20 md:w-20'

/**
 * Placeholder with the ring row's exact geometry, shown by the homepage
 * Suspense boundary while the live stories load.
 */
export function HomeStoriesSkeleton() {
   const t = useTranslations(MESSAGE_NAMESPACE.storeStories)
   return (
      <section aria-busy="true" aria-label={t('listLabel')}>
         <div aria-hidden="true" className={cn(ROW_CLASS, 'overflow-hidden')}>
            {Array.from({ length: SKELETON_COUNT }, (_, index) => (
               <div key={index} className={ITEM_CLASS}>
                  <Skeleton
                     variant="pill"
                     className={cn(CIRCLE_CLASS, 'shrink-0')}
                  />
                  <Skeleton variant="pill" className="h-3 w-12" />
               </div>
            ))}
         </div>
      </section>
   )
}

/**
 * Instagram-style story ring for the homepage: gradient-ringed circles in a
 * horizontally scrolling row (RTL: first story at the inline start, i.e.
 * the right), dimmed once seen. Tapping one opens the fullscreen viewer.
 * Renders nothing when there are no live stories.
 */
export function HomeStories({ stories }: Readonly<{ stories: PublicStory[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.storeStories)
   const seen = useSyncExternalStore(subscribeSeen, readSeen, () => EMPTY_SEEN)
   const [openIndex, setOpenIndex] = useState<number | null>(null)
   const returnFocusRef = useRef<HTMLElement | null>(null)

   const close = useCallback(() => {
      setOpenIndex(null)
      returnFocusRef.current?.focus()
   }, [])

   if (stories.length === 0) return null

   return (
      <section aria-label={t('listLabel')}>
         <div className={ROW_CLASS}>
            {stories.map((story, index) => {
               const isSeen = seen.has(story.id)
               return (
                  <ButtonBase
                     key={story.id}
                     type="button"
                     data-seen={isSeen}
                     aria-label={t('openStory', { caption: story.caption })}
                     onClick={(event) => {
                        returnFocusRef.current = event.currentTarget
                        setOpenIndex(index)
                     }}
                     className={cn(ITEM_CLASS, 'group rounded-3xl')}
                  >
                     <span
                        className={cn(
                           CIRCLE_CLASS,
                           'block shrink-0 rounded-full p-0.5 transition-transform motion-safe:group-hover:scale-105 md:p-1',
                           isSeen ? 'bg-muted' : 'bg-brand-gradient'
                        )}
                     >
                        <span className="relative block h-full w-full overflow-hidden rounded-full border-2 border-background bg-muted">
                           <Image
                              src={story.image}
                              alt={story.caption}
                              fill
                              sizes="(min-width: 768px) 80px, 64px"
                              className={cn(
                                 'object-cover',
                                 isSeen && 'opacity-60'
                              )}
                           />
                        </span>
                     </span>
                     <span
                        className={cn(
                           'w-full truncate text-center text-xs font-semibold leading-5',
                           isSeen ? 'text-muted-foreground' : 'text-foreground'
                        )}
                     >
                        {story.caption}
                     </span>
                  </ButtonBase>
               )
            })}
         </div>
         {openIndex === null ? null : (
            <StoryViewer
               stories={stories}
               index={openIndex}
               onNavigate={setOpenIndex}
               onClose={close}
            />
         )}
      </section>
   )
}

/**
 * Segmented progress bars plus the auto-advance clock. Keyed by story in
 * the viewer, so each story starts at zero; pausing (hold, hover, hidden
 * tab) freezes the elapsed time instead of restarting it.
 */
function StoryProgress({
   count,
   index,
   paused,
   reducedMotion,
   onComplete,
}: Readonly<{
   count: number
   index: number
   paused: boolean
   reducedMotion: boolean
   onComplete: () => void
}>) {
   const [elapsed, setElapsed] = useState(0)

   useEffect(() => {
      if (paused || reducedMotion) return
      const timer = globalThis.setInterval(() => {
         setElapsed((value) =>
            Math.min(value + PROGRESS_TICK_MS, STORY_DURATION_MS)
         )
      }, PROGRESS_TICK_MS)
      return () => {
         globalThis.clearInterval(timer)
      }
   }, [paused, reducedMotion])

   useEffect(() => {
      if (elapsed >= STORY_DURATION_MS) onComplete()
   }, [elapsed, onComplete])

   return (
      <div
         aria-hidden="true"
         className="pointer-events-none absolute inset-x-3 top-3 z-20 flex gap-1.5"
      >
         {Array.from({ length: count }, (_, barIndex) => {
            let fill = 0
            if (barIndex < index) fill = 100
            else if (barIndex === index)
               fill = Math.round((elapsed / STORY_DURATION_MS) * 100)
            return (
               <span
                  key={barIndex}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/35"
               >
                  <span
                     data-story-progress={barIndex}
                     className="block h-full w-(--story-progress) rounded-full bg-white"
                     style={{ '--story-progress': `${fill}%` } as CSSProperties}
                  />
               </span>
            )
         })}
      </div>
   )
}

/**
 * Fullscreen story viewer (centered 9:16 frame on larger screens).
 *
 * RTL navigation mirrors Instagram's RTL layout and this shop's reading
 * direction — forward is leftward, the same direction as the homepage
 * CTA arrow: tap the left half, press ArrowLeft, or swipe right for the
 * next story; tap the right half, ArrowRight, or swipe left for the
 * previous one. Progress segments run right-to-left with the first story
 * at the inline start. Holding a press or hovering pauses the clock;
 * prefers-reduced-motion disables auto-advance entirely.
 */
function StoryViewer({
   stories,
   index,
   onNavigate,
   onClose,
}: Readonly<{
   stories: PublicStory[]
   index: number
   onNavigate: (index: number) => void
   onClose: () => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.storeStories)
   const story = stories[index]
   const reducedMotion = useSyncExternalStore(
      subscribeMotion,
      reducedMotionSnapshot,
      serverMotionSnapshot
   )
   const [held, setHeld] = useState(false)
   const [hovering, setHovering] = useState(false)
   const [tabHidden, setTabHidden] = useState(false)
   /* Bumped when "previous" is tapped on the first story, restarting it. */
   const [restartNonce, setRestartNonce] = useState(0)
   const closeRef = useRef<HTMLButtonElement>(null)
   const pressRef = useRef<{ x: number; at: number } | null>(null)
   const suppressTapUntilRef = useRef(0)

   const goNext = useCallback(() => {
      if (index < stories.length - 1) onNavigate(index + 1)
      else onClose()
   }, [index, onClose, onNavigate, stories.length])

   const goPrev = useCallback(() => {
      if (index > 0) onNavigate(index - 1)
      else setRestartNonce((value) => value + 1)
   }, [index, onNavigate])

   /* Seen as soon as it is on screen, whichever way the shopper arrived. */
   useEffect(() => {
      if (story) markSeen(story.id)
   }, [story])

   /* Focus the close button on open; lock body scroll while open. */
   useEffect(() => {
      closeRef.current?.focus()
      const previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
         document.body.style.overflow = previousOverflow
      }
   }, [])

   useEffect(() => {
      function onKeyDown(event: KeyboardEvent) {
         switch (event.key) {
            case 'Escape': {
               onClose()
               break
            }
            /* RTL: left is forward, right goes back. */
            case 'ArrowLeft': {
               goNext()
               break
            }
            case 'ArrowRight': {
               goPrev()
               break
            }
            default: {
               break
            }
         }
      }
      globalThis.addEventListener('keydown', onKeyDown)
      return () => {
         globalThis.removeEventListener('keydown', onKeyDown)
      }
   }, [goNext, goPrev, onClose])

   useEffect(() => {
      function onVisibilityChange() {
         setTabHidden(document.hidden)
      }
      document.addEventListener('visibilitychange', onVisibilityChange)
      return () => {
         document.removeEventListener('visibilitychange', onVisibilityChange)
      }
   }, [])

   if (!story) return null

   const href = safeStoryHref(story.linkUrl)
   const paused = held || hovering || tabHidden

   function onPointerDown(event: ReactPointerEvent) {
      pressRef.current = { x: event.clientX, at: Date.now() }
      setHeld(true)
   }

   function endPress(event: ReactPointerEvent, swipe: boolean) {
      setHeld(false)
      const press = pressRef.current
      pressRef.current = null
      if (!press) return
      const deltaX = event.clientX - press.x
      const heldLong = Date.now() - press.at > HOLD_THRESHOLD_MS
      if (swipe && Math.abs(deltaX) > SWIPE_THRESHOLD_PX) {
         /* RTL: dragging right pulls the next story in from the left. */
         suppressTapUntilRef.current = Date.now() + HOLD_THRESHOLD_MS
         if (deltaX > 0) goNext()
         else goPrev()
      } else if (heldLong) {
         /* The release click after a hold must not navigate. */
         suppressTapUntilRef.current = Date.now() + HOLD_THRESHOLD_MS
      }
   }

   function tap(navigate: () => void) {
      if (Date.now() < suppressTapUntilRef.current) return
      navigate()
   }

   return createPortal(
      <div
         role="dialog"
         aria-modal="true"
         aria-label={t('viewerLabel', { caption: story.caption })}
         className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      >
         {/* Backdrop: click outside the frame to close (desktop). Hidden
             from assistive tech — the labelled close button covers it. */}
         <ButtonBase
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={onClose}
            className="absolute inset-0"
         />
         <div
            className="relative z-10 h-dvh w-full overflow-hidden bg-black sm:aspect-story sm:h-[calc(100dvh-3rem)] sm:w-auto sm:max-w-full sm:rounded-3xl"
            onPointerDown={onPointerDown}
            onPointerUp={(event) => {
               endPress(event, true)
            }}
            onPointerCancel={(event) => {
               endPress(event, false)
            }}
            onPointerEnter={(event) => {
               if (event.pointerType === 'mouse') setHovering(true)
            }}
            onPointerLeave={(event) => {
               if (event.pointerType === 'mouse') setHovering(false)
               setHeld(false)
               pressRef.current = null
            }}
         >
            <Image
               key={story.id}
               src={story.image}
               alt={story.caption}
               fill
               sizes="(min-width: 640px) 480px, 100vw"
               className="object-cover"
            />
            <div
               aria-hidden="true"
               className="pointer-events-none absolute inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-black/60 to-transparent"
            />
            <div
               aria-hidden="true"
               className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 bg-gradient-to-t from-black/70 to-transparent"
            />

            <StoryProgress
               key={`${story.id}-${restartNonce}`}
               count={stories.length}
               index={index}
               paused={paused}
               reducedMotion={reducedMotion}
               onComplete={goNext}
            />

            <ButtonBase
               ref={closeRef}
               type="button"
               aria-label={t('close')}
               onClick={onClose}
               className="absolute end-3 top-6 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/70"
            >
               <XIcon className="h-5 w-5" aria-hidden="true" />
            </ButtonBase>

            {/* Tap halves: inline-start (right in RTL) is previous,
                inline-end (left) is next. Chevrons show on desktop. */}
            <ButtonBase
               type="button"
               aria-label={t('prev')}
               onClick={() => {
                  tap(goPrev)
               }}
               className="absolute inset-y-0 start-0 z-20 w-1/2 focus-visible:ring-inset"
            >
               <span className="absolute start-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur md:inline-flex">
                  <ChevronRightIcon className="h-6 w-6" aria-hidden="true" />
               </span>
            </ButtonBase>
            <ButtonBase
               type="button"
               aria-label={t('next')}
               onClick={() => {
                  tap(goNext)
               }}
               className="absolute inset-y-0 end-0 z-20 w-1/2 focus-visible:ring-inset"
            >
               <span className="absolute end-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur md:inline-flex">
                  <ChevronLeftIcon className="h-6 w-6" aria-hidden="true" />
               </span>
            </ButtonBase>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
               <p className="text-base font-bold leading-7 text-white">
                  {story.caption}
               </p>
               <p aria-live="polite" className="sr-only">
                  {t('slidePosition', {
                     current: index + 1,
                     total: stories.length,
                  })}
               </p>
               {href ? (
                  <Link
                     href={href}
                     className="pointer-events-auto mt-3 inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-black text-black shadow-lift transition hover:bg-white/85"
                  >
                     {story.linkLabel?.trim() || t('view')}
                  </Link>
               ) : null}
            </div>
         </div>
      </div>,
      document.body
   )
}
