'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { Drawer } from '@/components/ui/drawer'
import { useRef, useState, useSyncExternalStore } from 'react'

const CONTRACT_CHANGE = 'change' as const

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

/** One filter subtree: inline on desktop, Radix focus-trapped drawer on phones. */
export function ResponsiveFilters({
   children,
   title,
}: Readonly<{ children: React.ReactNode; title: string }>) {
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
            className="mb-5 lg:sticky lg:top-20"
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
            className="min-h-11 w-full rounded-xl border border-border bg-card px-4 text-sm font-semibold"
         >
            {title}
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
            <div className="p-4" data-testid="listing-filters">
               {children}
            </div>
         </Drawer>
      </div>
   )
}
