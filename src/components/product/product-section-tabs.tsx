'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { preferredScrollBehavior } from '@/lib/motion'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

const VALUE_20_0PX_65_0PX = '-20% 0px -65% 0px' as const
const START = 'start' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_product_section_tabs' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * PDP section tabs with IntersectionObserver scroll-spy. Only the sections
 * present on the page are passed as tabs; clicking smooth-scrolls and moves
 * the selected tab. Uses scroll-margin (`scroll-mt-*`) on the sections to offset
 * the sticky header.
 */
export function ProductSectionTabs({
   tabs,
   className,
}: Readonly<{
   tabs: { id: string; label: string }[]
   className?: string
}>) {
   const [active, setActive] = useState(tabs[0]?.id ?? '')
   const navRef = useRef<HTMLElement>(null)
   const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])

   useEffect(() => {
      if (tabs.length === 0) return
      if (typeof IntersectionObserver === 'undefined') return

      const sections = tabs
         .map((tab) => {
            const formatLine41 = () => {
               const formatted = `#${CSS.escape(tab.id)}` as const
               return formatted
            }
            return document.querySelector<HTMLElement>(formatLine41())
         })
         .filter((node): node is HTMLElement => node !== null)
      if (sections.length === 0) return

      // Observer callbacks contain only changed entries, not every visible
      // section. Keep prior intersections so a newly reported lower section
      // cannot steal the highlight from one still nearer the viewport top.
      const visibleSections = new Map<Element, IntersectionObserverEntry>()
      const observer = new IntersectionObserver(
         (entries) => {
            /* Pick the section closest to the top of the viewport that is
               still meaningfully visible. */
            for (const entry of entries) {
               if (entry.isIntersecting)
                  visibleSections.set(entry.target, entry)
               else visibleSections.delete(entry.target)
            }
            const visible = [...visibleSections.values()].toSorted(
               (a, b) =>
                  Math.abs(a.boundingClientRect.top) -
                  Math.abs(b.boundingClientRect.top)
            )[0]
            if (visible?.target.id) setActive(visible.target.id)
         },
         { rootMargin: VALUE_20_0PX_65_0PX, threshold: 0 }
      )

      for (const section of sections) observer.observe(section)

      return () => {
         observer.disconnect()
      }
   }, [tabs])

   if (tabs.length === 0) return null

   return (
      <nav
         ref={navRef}
         aria-label={runtimeT('aria_labelLine71')}
         className={cn(
            'sticky top-16 z-30 -mx-4 overflow-x-auto border-b border-border bg-background/95 px-4 backdrop-blur',
            className
         )}
      >
         <div role="tablist" className="flex gap-1 whitespace-nowrap">
            {tabs.map((tab, index) => {
               const isActive = tab.id === active
               const formatTabLine115 = () => {
                  const formatted = `tab-${tab.id}` as const
                  return formatted
               }
               return (
                  <ButtonBase
                     key={tab.id}
                     role="tab"
                     aria-selected={isActive}
                     tabIndex={isActive ? 0 : -1}
                     ref={(node) => {
                        buttonRefs.current[index] = node
                     }}
                     onKeyDown={(event) => {
                        const movement: Partial<Record<string, number>> = {
                           ArrowLeft: 1,
                           ArrowRight: -1,
                           Home: -index,
                           End: tabs.length - 1 - index,
                        }
                        const delta = movement[event.key]
                        if (delta === undefined) return
                        event.preventDefault()
                        const nextIndex =
                           (index + delta + tabs.length) % tabs.length
                        buttonRefs.current[nextIndex]?.focus()
                        buttonRefs.current[nextIndex]?.click()
                     }}
                     aria-controls={tab.id}
                     id={formatTabLine115()}
                     onClick={() => {
                        setActive(tab.id)
                        const formatLine119 = () => {
                           const formatted = `#${CSS.escape(tab.id)}` as const
                           return formatted
                        }
                        document
                           .querySelector(formatLine119())
                           ?.scrollIntoView({
                              behavior: preferredScrollBehavior(),
                              block: START,
                           })
                     }}
                     className={cn(
                        'border-b-2 border-transparent px-4 py-3 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground md:text-sm',
                        isActive && 'border-digikala text-digikala'
                     )}
                  >
                     {tab.label}
                  </ButtonBase>
               )
            })}
         </div>
      </nav>
   )
}
