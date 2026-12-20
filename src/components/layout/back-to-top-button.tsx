'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { preferredScrollBehavior } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { ArrowUpIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

const BACK_TO_TOP_NAMESPACE = 'backToTop'
const SHOW_BUTTON_SCROLL_Y = 400
const SCROLL_EVENT = 'scroll'

/**
 * Floating «بازگشت به بالا» after 400px of scroll. Bottom offset clears the
 * mobile bottom navigation (56px + safe area).
 */
export function BackToTopButton({
   className,
}: Readonly<{ className?: string }>) {
   const t = useTranslations(BACK_TO_TOP_NAMESPACE)
   const [visible, setVisible] = useState(false)

   useEffect(() => {
      function onScroll() {
         setVisible(globalThis.scrollY > SHOW_BUTTON_SCROLL_Y)
      }
      onScroll()
      globalThis.addEventListener(SCROLL_EVENT, onScroll, { passive: true })
      return () => {
         globalThis.removeEventListener(SCROLL_EVENT, onScroll)
      }
   }, [])

   if (!visible) return null

   return (
      <ButtonBase
         type="button"
         aria-label={t('label')}
         onClick={() => {
            globalThis.scrollTo({ top: 0, behavior: preferredScrollBehavior() })
         }}
         className={cn(
            'fixed bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] end-4 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-lg transition hover:border-digikala hover:text-digikala lg:bottom-6',
            className
         )}
      >
         <ArrowUpIcon className="h-6 w-6" aria-hidden="true" />
      </ButtonBase>
   )
}
