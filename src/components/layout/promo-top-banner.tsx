'use client'

import { useStorefrontContent } from '@/components/content/content-provider'
import { ButtonBase } from '@/components/ui/button-base'
import { announcementVisible } from '@/lib/content-schema'
import {
   DISMISSED_SESSION_VALUE,
   PROMO_CLOCK_INTERVAL_MS,
   STOREFRONT_MESSAGE_NAMESPACE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { ShoppingBagIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'avalunashop:promo-top-dismissed:'

/* sessionStorage is the cross-mount source of truth; useSyncExternalStore
   reads it after hydration (server snapshot stays `false` so SSR markup matches the
   first client render). */
function unsubscribeNoop() {
   /* sessionStorage never changes behind our back in-tab; nothing to unsubscribe. */
}

const subscribeNoop = () => unsubscribeNoop
let storefrontClock = 0
const subscribeClock = (onChange: () => void) => {
   storefrontClock = Date.now()
   onChange()
   const timer = globalThis.setInterval(() => {
      storefrontClock = Date.now()
      onChange()
   }, PROMO_CLOCK_INTERVAL_MS)
   return () => {
      globalThis.clearInterval(timer)
   }
}
const getClockSnapshot = () => storefrontClock
const getClockServerSnapshot = () => 0

function getSnapshot(storageKey: string): boolean {
   try {
      return (
         globalThis.sessionStorage?.getItem(storageKey) ===
         DISMISSED_SESSION_VALUE
      )
   } catch {
      /* Storage blocked — keep showing the bar. */
      return false
   }
}

function getServerSnapshot(): boolean {
   return false
}

/** Persisted dismissal; local state covers browsers where storage is blocked. */
function dismiss(storageKey: string) {
   try {
      globalThis.sessionStorage?.setItem(storageKey, DISMISSED_SESSION_VALUE)
   } catch {
      /* Storage blocked — the bar just reappears next mount. */
   }
}

/**
 * The crimson announcement bar. Dismissed state lives in sessionStorage —
 * a closed promo stays closed for the visit, not forever.
 */
export function PromoTopBanner({
   className,
}: Readonly<{ className?: string }>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.promoTop)
   const { revision, content } = useStorefrontContent()
   const announcement = content.announcement
   const storageKey = `${STORAGE_KEY}${revision}`
   const [dismissedRevision, setDismissedRevision] = useState<string | null>(
      null
   )
   const dismissedThisSession = useSyncExternalStore(
      subscribeNoop,
      () => getSnapshot(storageKey),
      getServerSnapshot
   )
   const dismissed = dismissedRevision === revision || dismissedThisSession
   const now = useSyncExternalStore(
      subscribeClock,
      getClockSnapshot,
      getClockServerSnapshot
   )

   if (dismissed || !announcementVisible(content, now)) return null

   return (
      <div
         role="region"
         aria-label={t('aria')}
         className={cn(
            'relative flex h-9 items-center justify-center gap-2 bg-brand-gradient px-10 text-center text-2xs font-bold text-white md:h-10 md:text-xs',
            className
         )}
      >
         <ShoppingBagIcon
            className="hidden h-4 w-4 shrink-0 sm:block"
            aria-hidden="true"
         />
         <Link
            href={announcement.href}
            className="truncate underline-offset-4 transition hover:underline"
         >
            {announcement.text}
         </Link>
         <ButtonBase
            type="button"
            aria-label={t('dismiss')}
            onClick={() => {
               setDismissedRevision(revision)
               dismiss(storageKey)
            }}
            className="absolute end-2 inline-flex h-7 w-7 items-center justify-center rounded-full text-white/90 transition hover:bg-white/20 hover:text-white"
         >
            <XIcon className="h-4 w-4" aria-hidden="true" />
         </ButtonBase>
      </div>
   )
}
