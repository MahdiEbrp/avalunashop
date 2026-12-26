'use client'

import { useStorefrontContent } from '@/components/content/content-provider'
import { ButtonBase } from '@/components/ui/button-base'
import { appBannerHref, appBannerVisible } from '@/lib/content-schema'
import {
   DISMISSED_SESSION_VALUE,
   STOREFRONT_MESSAGE_NAMESPACE,
} from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { SmartphoneIcon, XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'avalunashop:app-install-dismissed'

/* sessionStorage is the cross-mount source of truth; useSyncExternalStore
   reads it after hydration (server snapshot stays `false` so SSR markup
   matches the first client render). */
function unsubscribeNoop() {
   /* sessionStorage never changes behind our back in-tab; nothing to unsubscribe. */
}

const subscribeNoop = () => unsubscribeNoop

function getSnapshot(): boolean {
   try {
      return (
         globalThis.sessionStorage?.getItem(STORAGE_KEY) ===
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
function dismiss() {
   try {
      globalThis.sessionStorage?.setItem(STORAGE_KEY, DISMISSED_SESSION_VALUE)
   } catch {
      /* Storage blocked — the bar just reappears next mount. */
   }
}

const IOS = 'ios' as const
const ANDROID = 'android' as const
const OTHER = 'other' as const
const IOS_AGENT = /iphone|ipad|ipod/i
const ANDROID_AGENT = /android/i

function getPlatformSnapshot(): typeof ANDROID | typeof IOS | typeof OTHER {
   const agent = globalThis.navigator?.userAgent ?? ''
   if (IOS_AGENT.test(agent)) return IOS
   if (ANDROID_AGENT.test(agent)) return ANDROID
   return OTHER
}

function getPlatformServerSnapshot(): typeof OTHER {
   return OTHER
}

/**
 * Mobile-only «install the app» bar, controlled from the admin panel
 * (settings → storefront content → announcement tab): it renders only when
 * the admin enabled it and configured a real store link, so a shop with no
 * app never advertises one. Content arrives server-side via
 * ContentProvider, so a disabled banner never flashes. Dismissal persists
 * for the session only. Hidden at ≥md entirely.
 */
export function AppInstallBanner({
   className,
}: Readonly<{ className?: string }>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.appInstall)
   const { content } = useStorefrontContent()
   const [dismissedLocally, setDismissedLocally] = useState(false)
   const dismissedThisSession = useSyncExternalStore(
      subscribeNoop,
      getSnapshot,
      getServerSnapshot
   )
   const platform = useSyncExternalStore(
      subscribeNoop,
      getPlatformSnapshot,
      getPlatformServerSnapshot
   )
   const dismissed = dismissedLocally || dismissedThisSession

   if (dismissed || !appBannerVisible(content)) return null
   const banner = content.appBanner

   return (
      <div
         role="region"
         aria-label={t('aria')}
         className={cn(
            'relative flex h-14 items-center gap-2 border-b border-border bg-digikala-soft px-3 md:hidden',
            className
         )}
      >
         <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-digikala text-digikala-foreground"
         >
            <SmartphoneIcon className="h-5 w-5" />
         </span>
         <span className="flex min-w-0 flex-col leading-4">
            <span className="text-2xs font-bold text-foreground">
               {banner.title || t('title')}
            </span>
            <span className="text-xs text-muted-foreground">
               {banner.subtitle || t('subtitle')}
            </span>
         </span>
         <Link
            href={appBannerHref(content, platform)}
            target="_blank"
            rel="noreferrer"
            className="ms-auto me-8 inline-flex h-8 shrink-0 items-center rounded-lg bg-digikala px-3 text-2xs font-bold text-digikala-foreground transition hover:bg-crimson"
         >
            {t('action')}
         </Link>
         <ButtonBase
            type="button"
            aria-label={t('dismiss')}
            onClick={() => {
               setDismissedLocally(true)
               dismiss()
            }}
            className="absolute end-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
         >
            <XIcon className="h-4 w-4" aria-hidden="true" />
         </ButtonBase>
      </div>
   )
}
