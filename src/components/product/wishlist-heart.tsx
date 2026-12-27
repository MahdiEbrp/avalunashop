'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { cn, isVariableValid } from '@/lib/utils'
import { HeartIcon, Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'

const LOADING = 'loading' as const
const API_WISHLIST = '/api/wishlist' as const
const DONE = 'done' as const
const LOGIN = '/login' as const
const HTTP_POST_METHOD = 'POST' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const WISHLIST_WRITE_FAILED_2 = 'WISHLIST_WRITE_FAILED' as const

/**
 * Heart toggle overlaid on product-card imagery. Guests are sent to /login
 * (the wishlist API is authenticated); members get optimistic toggling backed
 * by the server response.
 */
export function WishlistHeart({
   productId,
   productTitle,
   className,
   onWishlistChange,
}: Readonly<{
   productId: string
   productTitle?: string
   className?: string
   /** Fired after a confirmed toggle; the wishlist page drops the card. */
   onWishlistChange?: (active: boolean) => void
}>) {
   const { authenticated } = useAuthenticated()
   const formatProductIdAuthenticated = () => {
      const formatted = `${productId}:${authenticated}` as const
      return formatted
   }
   return (
      <WishlistHeartState
         key={formatProductIdAuthenticated()}
         productId={productId}
         productTitle={productTitle}
         className={className}
         authenticated={authenticated}
         onWishlistChange={onWishlistChange}
      />
   )
}

function WishlistHeartState({
   productId,
   productTitle,
   className,
   authenticated,
   onWishlistChange,
}: Readonly<{
   productId: string
   productTitle?: string
   className?: string
   authenticated: boolean
   onWishlistChange?: (active: boolean) => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.productDetail)
   const router = useRouter()
   const [saving, setSaving] = useState(false)
   const savingRef = useRef(false)
   const mutationController = useRef<AbortController | null>(null)
   const [active, setActive] = useState(false)
   /* Guests never fetch, so they are never loading: derive it instead of
      clearing a flag inside an effect. */
   const [fetchState, setFetchState] = useState<'loading' | 'done'>(LOADING)
   const loading = authenticated && fetchState === LOADING

   useEffect(() => {
      if (!authenticated) return

      const controller = new AbortController()
      fetch(API_WISHLIST, {
         cache: FETCH_CACHE_NO_STORE,
         signal: controller.signal,
      })
         .then((response) => (response.ok ? response.json() : []))
         .then((list: unknown) => {
            if (controller.signal.aborted) return
            if (Array.isArray(list)) {
               setActive(
                  list.some(
                     (entry) =>
                        isVariableValid(entry) &&
                        (entry as { id?: string }).id === productId
                  )
               )
            }
            setFetchState(DONE)
         })
         .catch(() => {
            if (controller.signal.aborted) return
            setFetchState(DONE)
         })

      return () => {
         controller.abort()
         mutationController.current?.abort()
      }
   }, [authenticated, productId])

   async function toggle() {
      if (!authenticated) {
         router.push(LOGIN)
         return
      }
      // A ref closes the same-event-loop gap before disabled reaches the DOM.
      if (savingRef.current) return
      savingRef.current = true
      setSaving(true)
      const controller = new AbortController()
      mutationController.current = controller
      const next = !active
      setActive(next)
      try {
         const response = await fetch(API_WISHLIST, {
            method: next ? HTTP_POST_METHOD : HTTP_DELETE_METHOD,
            signal: controller.signal,
            body: JSON.stringify({ productId, connect: next }),
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error(WISHLIST_WRITE_FAILED_2)
         onWishlistChange?.(next)
      } catch {
         if (controller.signal.aborted) return
         setActive(!next)
         toast.error(t('wishlistUpdateFailed'))
      } finally {
         savingRef.current = false
         if (!controller.signal.aborted) setSaving(false)
      }
   }

   const actionLabel = active ? t('removeFromWishlist') : t('addToWishlist')
   const formatActionLabelProductTitle = () => {
      const formatted = `${actionLabel}: ${productTitle}` as const
      return formatted
   }
   const accessibleLabel = productTitle
      ? formatActionLabelProductTitle()
      : actionLabel

   return (
      <ButtonBase
         type="button"
         aria-pressed={active}
         aria-label={accessibleLabel}
         disabled={loading || saving}
         aria-busy={loading || saving}
         onClick={() => void toggle()}
         className={cn(
            'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/60 bg-card/90 text-foreground shadow-sm backdrop-blur transition motion-safe:hover:scale-105 hover:border-digikala hover:text-digikala disabled:opacity-60',
            className
         )}
      >
         {loading || saving ? (
            <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
         ) : (
            <HeartIcon
               aria-hidden="true"
               className={cn(
                  'h-4 w-4',
                  active && 'fill-digikala text-digikala'
               )}
            />
         )}
      </ButtonBase>
   )
}
