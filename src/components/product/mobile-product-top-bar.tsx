'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { useAuthenticated } from '@/hooks/useAuthentication'
import { productPath } from '@/lib/product-url'
import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { absoluteUrl } from '@/lib/site-url'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { ChevronRightIcon, HeartIcon, Share2Icon } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const IDLE = 'idle' as const
const API_WISHLIST = '/api/wishlist' as const
const LOGIN = '/login' as const
const HTTP_POST_METHOD = 'POST' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const DONE = 'done' as const
const _2000 = 2000

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_mobile_product_top_bar' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * Mobile-only PDP top bar: back / share / wishlist. Self-contained island —
 * it owns its wishlist state (GET on mount, toggle on tap) instead of trying
 * to sync with the card-level hearts.
 */
export function MobileProductTopBar({
   title,
   productId,
   shareLabel,
   backLabel,
   wishlistLabel,
   removeWishlistLabel,
   className,
}: Readonly<{
   title: string
   productId: string
   shareLabel: string
   backLabel: string
   wishlistLabel: string
   removeWishlistLabel: string
   className?: string
}>) {
   const router = useRouter()
   const { authenticated } = useAuthenticated()
   const [shareState, setShareState] = useState<'idle' | 'done'>(IDLE)
   const [wishlisted, setWishlisted] = useState(false)

   useEffect(() => {
      if (!authenticated) return
      const controller = new AbortController()
      fetch(API_WISHLIST, {
         cache: FETCH_CACHE_NO_STORE,
         signal: controller.signal,
      })
         .then((response) => (response.ok ? response.json() : []))
         .then((list: unknown) => {
            if (Array.isArray(list)) {
               setWishlisted(
                  list.some(
                     (entry) =>
                        entry !== null &&
                        typeof entry === 'object' &&
                        (entry as { id?: string }).id === productId
                  )
               )
            }
         })
         .catch(() => {
            /* A failed read just leaves the heart unfilled. */
         })
      return () => {
         controller.abort()
      }
   }, [authenticated, productId])

   async function toggleWishlist() {
      if (!authenticated) {
         router.push(LOGIN)
         return
      }
      const next = !wishlisted
      setWishlisted(next)
      try {
         const response = await fetch(API_WISHLIST, {
            method: next ? HTTP_POST_METHOD : HTTP_DELETE_METHOD,
            body: JSON.stringify({ productId, connect: next }),
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) setWishlisted(!next)
      } catch {
         setWishlisted(!next)
      }
   }

   async function share() {
      const url = absoluteUrl(productPath(productId, title))
      try {
         if (typeof navigator !== 'undefined' && navigator.share) {
            await navigator.share({ title, url })
            return
         }
         await navigator.clipboard?.writeText(url)
         setShareState(DONE)
         globalThis.setTimeout(() => {
            setShareState(IDLE)
         }, _2000)
      } catch {
         /* User dismissed the share sheet — nothing to report. */
      }
   }

   return (
      <div
         className={cn(
            'fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-border bg-background/95 px-2 backdrop-blur lg:hidden',
            className
         )}
      >
         <ButtonBase
            type="button"
            aria-label={backLabel}
            onClick={() => {
               router.back()
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-secondary"
         >
            <ChevronRightIcon className="h-6 w-6" aria-hidden="true" />
         </ButtonBase>
         <span className="min-w-0 flex-1 truncate text-center text-xs font-medium text-foreground">
            {shareState === DONE ? runtimeT('messageLine120') : title}
         </span>
         <div className="flex items-center">
            <ButtonBase
               type="button"
               aria-label={shareLabel}
               onClick={() => void share()}
               className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-secondary"
            >
               <Share2Icon className="h-5 w-5" aria-hidden="true" />
            </ButtonBase>
            <ButtonBase
               type="button"
               aria-pressed={wishlisted}
               aria-label={wishlisted ? removeWishlistLabel : wishlistLabel}
               onClick={() => void toggleWishlist()}
               className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-secondary"
            >
               <HeartIcon
                  aria-hidden="true"
                  className={cn(
                     'h-5 w-5',
                     wishlisted && 'fill-digikala text-digikala'
                  )}
               />
            </ButtonBase>
         </div>
      </div>
   )
}
