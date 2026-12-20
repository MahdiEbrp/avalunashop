'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { preferredScrollBehavior } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { useEffect, useRef, useState } from 'react'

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
         .map((tab) =>
            document.querySelector<HTMLElement>(`#${CSS.escape(tab.id)}`)
         )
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
         { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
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
         aria-label="بخش‌های محصول"
         className={cn(
            'sticky top-16 z-30 -mx-4 overflow-x-auto border-b border-border bg-background/95 px-4 backdrop-blur',
            className
         )}
      >
         <div role="tablist" className="flex gap-1 whitespace-nowrap">
            {tabs.map((tab, index) => {
               const isActive = tab.id === active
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
                     id={`tab-${tab.id}`}
                     onClick={() => {
                        setActive(tab.id)
                        document
                           .querySelector(`#${CSS.escape(tab.id)}`)
                           ?.scrollIntoView({
                              behavior: preferredScrollBehavior(),
                              block: 'start',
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
