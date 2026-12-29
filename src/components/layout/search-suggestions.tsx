import { ButtonBase } from '@/components/ui/button-base'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   QUERY_PLACEHOLDER,
   SEARCH_MIN_QUERY_LENGTH,
   STOREFRONT_MESSAGE_NAMESPACE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { ArrowLeftIcon, Loader2Icon, SearchIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'

const SUGGESTED_TITLE = 'suggestedTitle' as const

export interface SuggestProduct {
   id: string
   title: string
   image: string | null
   brand: string | null
}

export interface SuggestResults {
   products: SuggestProduct[]
   suggestions: string[]
   /** True when products are newest-item suggestions, not matches. */
   isFallback?: boolean
}

/**
 * The combobox listbox rendered under the search input (and inside the mobile
 * overlay). Keyboard state (`activeIndex`) is owned by the parent so input
 * and list share one state machine; pointer and keyboard users share click activation. Mouse down prevents
 * input blur; hover updates the active row.
 */
export function SearchSuggestions({
   query,
   results,
   loading,
   activeIndex,
   listboxId,
   optionId,
   onSelectProduct,
   onSelectQuery,
   onSelectSuggestion,
   onHover,
   showAllLabel,
   noResultsLabel,
   suggestionsLabel,
   className,
   anchored = true,
}: Readonly<{
   query: string
   results: SuggestResults
   loading: boolean
   activeIndex: number
   listboxId: string
   optionId: (index: number) => string
   onSelectProduct: (product: SuggestProduct) => void
   onSelectQuery: () => void
   onSelectSuggestion: (suggestion: string) => void
   onHover: (index: number) => void
   showAllLabel: string
   noResultsLabel: string
   suggestionsLabel: string
   className?: string
   /** false renders in normal flow (mobile overlay) instead of absolute. */
   anchored?: boolean
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storefrontAssets)
   const searchT = useTranslations(MESSAGE_NAMESPACE.searchBar)
   const { products, suggestions, isFallback } = results
   const showAllIndex = products.length
   const trimmed = query.trim()

   return (
      <div
         id={listboxId}
         role="listbox"
         aria-label={suggestionsLabel}
         className={cn(
            anchored
               ? 'absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 max-h-[70svh] overflow-y-auto rounded-2xl border border-border bg-popover p-2 shadow-xl'
               : 'max-h-none w-full',
            className
         )}
      >
         {loading ? (
            <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
               <Loader2Icon
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
               />
               {t('searching')}
            </div>
         ) : null}

         {!loading && products.length === 0 && suggestions.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
               {noResultsLabel}
            </p>
         ) : null}

         {!loading && isFallback && products.length > 0 ? (
            <p className="px-2 pb-1 pt-2 text-2xs font-bold text-muted-foreground">
               {searchT(SUGGESTED_TITLE)}
            </p>
         ) : null}

         {!loading && suggestions.length > 0 ? (
            <div className="mb-1 flex flex-wrap items-center gap-1.5 border-b border-border pb-2">
               <SearchIcon
                  className="h-3.5 w-3.5 text-muted-foreground"
                  aria-hidden="true"
               />
               {suggestions.map((suggestion) => (
                  <ButtonBase
                     key={suggestion}
                     type="button"
                     onMouseDown={(event) => {
                        event.preventDefault()
                     }}
                     onClick={() => {
                        onSelectSuggestion(suggestion)
                     }}
                     className="rounded-full bg-secondary px-2.5 py-1 text-2xs font-medium text-foreground transition hover:bg-digikala-soft hover:text-digikala"
                  >
                     {suggestion}
                  </ButtonBase>
               ))}
            </div>
         ) : null}

         {products.map((product, index) => {
            const isActive = activeIndex === index
            return (
               <ButtonBase
                  key={product.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={isActive}
                  type="button"
                  onMouseDown={(event) => {
                     event.preventDefault()
                  }}
                  onClick={() => {
                     onSelectProduct(product)
                  }}
                  onMouseEnter={() => {
                     onHover(index)
                  }}
                  className={cn(
                     'flex w-full items-center gap-3 rounded-xl p-2 text-right transition-colors',
                     isActive ? 'bg-digikala-soft' : 'hover:bg-secondary'
                  )}
               >
                  <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-secondary">
                     {product.image ? (
                        <Image
                           src={product.image}
                           alt=""
                           fill
                           sizes="48px"
                           className="object-contain p-0.5"
                        />
                     ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                     <span className="line-clamp-1 text-xs font-medium text-foreground">
                        {product.title}
                     </span>
                     {product.brand ? (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                           {product.brand}
                        </span>
                     ) : null}
                  </span>
               </ButtonBase>
            )
         })}

         {!loading &&
         !isFallback &&
         trimmed.length >= SEARCH_MIN_QUERY_LENGTH ? (
            <ButtonBase
               onClick={() => {
                  onSelectQuery()
               }}
               id={optionId(showAllIndex)}
               type="button"
               role="option"
               aria-selected={activeIndex === showAllIndex}
               onMouseDown={(event) => {
                  event.preventDefault()
               }}
               onMouseEnter={() => {
                  onHover(showAllIndex)
               }}
               className={cn(
                  'mt-1 flex w-full items-center justify-between gap-2 rounded-xl border-t border-border p-2.5 text-xs font-bold text-digikala transition-colors',
                  activeIndex === showAllIndex
                     ? 'bg-digikala-soft'
                     : 'hover:bg-secondary'
               )}
            >
               <span className="line-clamp-1">
                  {showAllLabel.replace(QUERY_PLACEHOLDER, trimmed)}
               </span>
               <ArrowLeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            </ButtonBase>
         ) : null}
      </div>
   )
}
