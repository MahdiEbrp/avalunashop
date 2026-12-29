'use client'

import { Button } from '@/components/ui/button'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import {
   Dialog,
   DialogOverlay,
   DialogPortal,
   DialogTitle,
   DialogTrigger,
} from '@/components/ui/dialog'
import { productPath } from '@/lib/product-url'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { Content as DialogContent } from '@radix-ui/react-dialog'
import { SearchIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import {
   SearchSuggestions,
   type SuggestProduct,
   type SuggestResults,
} from './search-suggestions'

const PAIR_COUNT = 2
const ABORT_ERROR = 'AbortError' as const
const POINTERDOWN = 'pointerdown' as const
const ARROW_DOWN = 'ArrowDown' as const
const ARROW_UP = 'ArrowUp' as const
const ENTER = 'Enter' as const
const ESCAPE = 'Escape' as const

const EMPTY_RESULTS: SuggestResults = { products: [], suggestions: [] }
const DEBOUNCE_MS = 300

/**
 * Header search: 300ms-debounced autocomplete against
 * `/api/products/suggest`, full keyboard support (ArrowUp/ArrowDown/Enter,
 * Escape), an anchored listbox on desktop and a full-screen overlay on
 * mobile (<md). The mobile dialog is portaled out of the sticky header.
 */
export function SearchBar({ className }: Readonly<{ className?: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.searchBar)
   const router = useRouter()
   const listboxId = useId()
   const optionId = useCallback(
      (index: number) => {
         const formatListboxIdOptionIndex = () => {
            const formatted = `${listboxId}-option-${index}` as const
            return formatted
         }
         return formatListboxIdOptionIndex()
      },
      [listboxId]
   )
   const overlayOptionId = useCallback(
      (index: number) => {
         const formatListboxIdOverlayOptionIndex = () => {
            const formatted = `${listboxId}-overlay-option-${index}` as const
            return formatted
         }
         return formatListboxIdOverlayOptionIndex()
      },
      [listboxId]
   )
   const overlayListboxId = `${listboxId}-overlay`

   const [query, setQuery] = useState('')
   const [results, setResults] = useState<SuggestResults>(EMPTY_RESULTS)
   const [loading, setLoading] = useState(false)
   const [open, setOpen] = useState(false)
   const [activeIndex, setActiveIndex] = useState(-1)
   const [overlayOpen, setOverlayOpen] = useState(false)
   const rootRef = useRef<HTMLDivElement>(null)
   const inputRef = useRef<HTMLInputElement>(null)
   const overlayInputRef = useRef<HTMLInputElement>(null)

   const listVisible = open && query.trim().length >= PAIR_COUNT
   const showAllOption = results.isFallback ? 0 : 1
   const optionCount =
      loading || !listVisible ? 0 : results.products.length + showAllOption

   /* Debounced fetch with cancellation of the previous in-flight request. */
   useEffect(() => {
      const trimmed = query.trim()
      if (trimmed.length < PAIR_COUNT) {
         // Clear stale results when a previous async search is no longer valid.
         // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize stale asynchronous search results with the current query.
         setResults(EMPTY_RESULTS)
         setLoading(false)
         setActiveIndex(-1)
         return
      }

      setLoading(true)
      const controller = new AbortController()
      const timer = globalThis.setTimeout(() => {
         const formatApiProductsSuggestQEncodeUricomponentTrimm =
            `/api/products/suggest?q=${encodeURIComponent(trimmed)}` as const
         fetch(formatApiProductsSuggestQEncodeUricomponentTrimm, {
            signal: controller.signal,
            cache: FETCH_CACHE_NO_STORE,
         })
            .then((response) => (response.ok ? response.json() : EMPTY_RESULTS))
            .then((body: SuggestResults) => {
               if (controller.signal.aborted) return
               setResults({
                  products: Array.isArray(body.products) ? body.products : [],
                  suggestions: Array.isArray(body.suggestions)
                     ? body.suggestions
                     : [],
                  isFallback: body.isFallback === true,
               })
               setActiveIndex(-1)
               setLoading(false)
            })
            .catch((error: unknown) => {
               if (
                  controller.signal.aborted ||
                  (error instanceof DOMException && error.name === ABORT_ERROR)
               ) {
                  return
               }
               setResults(EMPTY_RESULTS)
               setLoading(false)
            })
      }, DEBOUNCE_MS)

      return () => {
         controller.abort()
         globalThis.clearTimeout(timer)
      }
   }, [query])

   /* Close the anchored listbox on outside click. */
   useEffect(() => {
      if (!open || overlayOpen) return
      function onPointerDown(event: PointerEvent) {
         if (
            rootRef.current &&
            !rootRef.current.contains(event.target as Node)
         ) {
            setOpen(false)
         }
      }
      globalThis.addEventListener(POINTERDOWN, onPointerDown)
      return () => {
         globalThis.removeEventListener(POINTERDOWN, onPointerDown)
      }
   }, [open, overlayOpen])

   const closeOverlay = useCallback(() => {
      setOverlayOpen(false)
      setOpen(false)
      setActiveIndex(-1)
   }, [])

   const goToSearch = useCallback(
      (value: string) => {
         const trimmed = value.trim()
         /* Every caller guarantees a non-empty trimmed query (the enter guard
            and the `query.trim().length >= 2` render gate). */
         setOpen(false)
         setOverlayOpen(false)
         const formatProductsQEncodeUricomponentTrimmed = () => {
            const formatted =
               `/products?q=${encodeURIComponent(trimmed)}` as const
            return formatted
         }
         router.push(formatProductsQEncodeUricomponentTrimmed())
      },
      [router]
   )

   const goToProduct = useCallback(
      (product: SuggestProduct) => {
         setOpen(false)
         setOverlayOpen(false)
         router.push(productPath(product.id, product.title))
      },
      [router]
   )

   function submitSelection(event: React.KeyboardEvent<HTMLInputElement>) {
      const trimmed = query.trim()
      if (canSelect && activeIndex < results.products.length) {
         event.preventDefault()
         goToProduct(results.products[activeIndex])
         return
      }
      if (canSelect && activeIndex === results.products.length) {
         event.preventDefault()
         goToSearch(trimmed)
         return
      }
      if (trimmed) {
         event.preventDefault()
         goToSearch(trimmed)
      }
   }

   const canSelect = listVisible && !loading && activeIndex >= 0

   function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
      if (event.nativeEvent.isComposing) return
      if (event.key === ARROW_DOWN) {
         if (optionCount === 0) return
         event.preventDefault()
         setOpen(true)
         setActiveIndex((current) => (current + 1) % optionCount)
         return
      }
      if (event.key === ARROW_UP) {
         if (optionCount === 0) return
         event.preventDefault()
         setActiveIndex((current) => (current - 1 + optionCount) % optionCount)
         return
      }
      if (event.key === ENTER) {
         submitSelection(event)
         return
      }
      if (event.key === ESCAPE) {
         setOpen(false)
         setActiveIndex(-1)
         setOverlayOpen(false)
      }
   }

   function updateQuery(value: string) {
      setQuery(value)
      setResults(EMPTY_RESULTS)
      setActiveIndex(-1)
      setOpen(true)
   }

   const suggestions = (
      <SearchSuggestions
         query={query}
         results={results}
         loading={loading}
         activeIndex={activeIndex}
         listboxId={listboxId}
         optionId={optionId}
         onSelectProduct={goToProduct}
         onSelectQuery={() => {
            goToSearch(query)
         }}
         onSelectSuggestion={updateQuery}
         onHover={setActiveIndex}
         showAllLabel={t('showAll', { query: query.trim() })}
         noResultsLabel={t('noResults')}
         suggestionsLabel={t('suggestionsLabel')}
      />
   )

   const input = (
      overlay: boolean,
      controlsId: string,
      activeDescendant: string | undefined
   ) => (
      <div
         className={cn(
            'relative flex h-11 w-full items-center overflow-hidden rounded-xl bg-secondary transition-colors focus-within:bg-accent'
         )}
      >
         <SearchIcon
            className="pointer-events-none ms-3 h-5 w-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
         />
         <ControlInput
            ref={overlay ? overlayInputRef : inputRef}
            type="search"
            role="combobox"
            aria-expanded={listVisible}
            aria-controls={listVisible ? controlsId : undefined}
            aria-activedescendant={
               listVisible && !loading ? activeDescendant : undefined
            }
            aria-autocomplete="list"
            aria-label={t('inputAria')}
            autoComplete="off"
            spellCheck={false}
            value={query}
            placeholder={t('placeholder')}
            onChange={(event) => {
               updateQuery(event.target.value)
            }}
            onFocus={() => {
               setOpen(true)
            }}
            onKeyDown={onKeyDown}
            className="h-full w-full rounded-none border-0 bg-transparent px-2 text-sm text-foreground shadow-none outline-none placeholder:text-muted-foreground focus-visible:ring-0 [&::-webkit-search-cancel-button]:hidden"
         />
         {query ? (
            <ButtonBase
               type="button"
               aria-label={t('clear')}
               onClick={() => {
                  setQuery('')
                  setActiveIndex(-1)
                  if (overlay) overlayInputRef.current?.focus()
                  else inputRef.current?.focus()
               }}
               className="me-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
               <XIcon className="h-4 w-4" aria-hidden="true" />
            </ButtonBase>
         ) : null}
      </div>
   )

   return (
      <>
         {/* Desktop / tablet bar */}
         <div
            ref={rootRef}
            className={cn(
               'relative hidden h-full items-center md:flex',
               className
            )}
         >
            <div className="relative w-full">
               {input(
                  false,
                  listboxId,
                  activeIndex >= 0 ? optionId(activeIndex) : undefined
               )}
               {!overlayOpen && listVisible ? suggestions : null}
            </div>
         </div>

         <Dialog
            open={overlayOpen}
            onOpenChange={(next) => {
               setOverlayOpen(next)
               setOpen(next)
               setActiveIndex(-1)
            }}
         >
            {/* Mobile trigger */}
            <DialogTrigger asChild>
               <Button
                  type="button"
                  variant="ghost"
                  size="tile"
                  aria-label={t('inputAria')}
                  className="cursor-pointer md:hidden"
               >
                  <SearchIcon className="h-6 w-6" aria-hidden="true" />
               </Button>
            </DialogTrigger>
            {/* Portal escapes the sticky header's backdrop-filter containing block.
             Radix owns focus trapping/restoration, Escape and body scroll lock. */}
            <DialogPortal>
               <DialogOverlay />
               <DialogContent
                  aria-describedby={undefined}
                  dir="rtl"
                  onOpenAutoFocus={(event) => {
                     event.preventDefault()
                     overlayInputRef.current?.focus()
                  }}
                  className="fixed inset-0 z-50 flex flex-col bg-background"
               >
                  <DialogTitle className="sr-only">
                     {t('inputAria')}
                  </DialogTitle>
                  <div className="flex h-14 items-center gap-2 border-b border-border px-3">
                     <div className="relative flex-1">
                        {input(
                           true,
                           overlayListboxId,
                           activeIndex >= 0
                              ? overlayOptionId(activeIndex)
                              : undefined
                        )}
                     </div>
                     <Button
                        type="button"
                        variant="ghost"
                        size="tile"
                        aria-label={t('close')}
                        onClick={closeOverlay}
                        className="cursor-pointer"
                     >
                        <XIcon className="h-6 w-6" aria-hidden="true" />
                     </Button>
                  </div>
                  <div className="relative flex-1 overflow-y-auto p-3">
                     {listVisible ? (
                        <div className="relative">
                           {/* The listbox is anchored statically inside the overlay */}
                           <SearchSuggestions
                              query={query}
                              results={results}
                              loading={loading}
                              activeIndex={activeIndex}
                              listboxId={overlayListboxId}
                              optionId={overlayOptionId}
                              onSelectProduct={goToProduct}
                              onSelectQuery={() => {
                                 goToSearch(query)
                              }}
                              onSelectSuggestion={updateQuery}
                              onHover={setActiveIndex}
                              showAllLabel={t('showAll', {
                                 query: query.trim(),
                              })}
                              noResultsLabel={t('noResults')}
                              suggestionsLabel={t('suggestionsLabel')}
                              anchored={false}
                              className="rounded-none border-0 bg-transparent p-0 shadow-none"
                           />
                        </div>
                     ) : (
                        <p className="p-6 text-center text-xs text-muted-foreground">
                           {t('hint')}
                        </p>
                     )}
                  </div>
               </DialogContent>
            </DialogPortal>
         </Dialog>
      </>
   )
}
