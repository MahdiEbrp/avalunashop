'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { Drawer } from '@/components/ui/drawer'
import { SlidersHorizontalIcon } from 'lucide-react'
import { useRef, useState, useSyncExternalStore } from 'react'

const CONTRACT_CHANGE = 'change' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const

const mobileQuery = '(max-width: 63.999rem)'
function subscribe(onChange: () => void) {
   const media = globalThis.matchMedia(mobileQuery)
   media.addEventListener(CONTRACT_CHANGE, onChange)
   return () => {
      media.removeEventListener(CONTRACT_CHANGE, onChange)
   }
}
const mobileSnapshot = () => globalThis.matchMedia(mobileQuery).matches
const serverSnapshot = () => false

/**
 * One filter subtree: a sticky panel on desktop, a Radix focus-trapped
 * bottom drawer on phones. The mobile trigger carries the active-filter
 * count so a shopper can tell filters are in force without opening it.
 */
export function ResponsiveFilters({
   children,
   title,
   activeCount = 0,
   activeCountLabel,
}: Readonly<{
   children: React.ReactNode
   title: string
   activeCount?: number
   activeCountLabel?: string
}>) {
   const mobile = useSyncExternalStore(
      subscribe,
      mobileSnapshot,
      serverSnapshot
   )
   const [open, setOpen] = useState(false)
   const trigger = useRef<HTMLButtonElement>(null)
   if (!mobile)
      return (
         <aside
            data-testid="listing-filters"
            aria-label={title}
            className="listing-sidebar mb-5 overflow-y-auto overscroll-contain rounded-3xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-20"
         >
            {children}
         </aside>
      )
   return (
      <div className="mb-5">
         <ButtonBase
            ref={trigger}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => {
               setOpen(true)
            }}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 text-sm font-semibold shadow-card transition-colors hover:bg-secondary"
         >
            <SlidersHorizontalIcon
               className="h-4.5 w-4.5 text-muted-foreground"
               aria-hidden="true"
            />
            {title}
            {activeCount > 0 ? (
               <>
                  <span
                     aria-hidden="true"
                     className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold tabular-nums text-primary-foreground"
                  >
                     {activeCount.toLocaleString(PERSIAN_REGION_LOCALE)}
                  </span>
                  {activeCountLabel ? (
                     <span className="sr-only">{activeCountLabel}</span>
                  ) : null}
               </>
            ) : null}
         </ButtonBase>
         <Drawer
            isOpen={open}
            onClose={() => {
               setOpen(false)
            }}
            onCloseAutoFocus={(event) => {
               event.preventDefault()
               trigger.current?.focus()
            }}
            title={title}
            side="bottom"
         >
            <div className="p-5" data-testid="listing-filters">
               {children}
            </div>
         </Drawer>
      </div>
   )
}
