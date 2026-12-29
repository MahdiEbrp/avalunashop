'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { CornerDownLeft, Search } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { ADMIN_NAV_ROUTES } from './nav-routes'

const ARROW_DOWN = 'ArrowDown' as const
const ARROW_UP = 'ArrowUp' as const
const ENTER = 'Enter' as const
const ESCAPE = 'Escape' as const
const INPUT_2 = 'INPUT' as const
const TEXTAREA_2 = 'TEXTAREA' as const
const STRING_EVENT_KEY_TO_LOWER_CASE = 'k' as const
const STRING_IF_KEY_G = 'g' as const
const ROOT_PATH = '/' as const
const STRING_ELSE_IF_KEY_N = 'n' as const
const ADMIN_PRODUCTS_NEW = '/admin/products/new' as const
const KEYDOWN = 'keydown' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_admin_command_palette' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface CommandPaletteProps {
   open: boolean
   onOpenChange: (open: boolean) => void
}

interface PaletteItem {
   id: string
   label: string
   href: string
   hint?: string
}

/**
 * ⌘K / Ctrl+K quick navigation.
 *
 * Pages and a bare order number resolve locally and instantly; product and
 * order records come from /api/admin/search (debounced, permission-gated
 * server-side), because the placeholder promises them and a local list
 * cannot know the catalogue.
 */
export function CommandPalette({
   open,
   onOpenChange,
}: Readonly<CommandPaletteProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminNav)
   const router = useRouter()
   const [query, setQuery] = React.useState('')
   const [remoteResult, setRemoteResult] = React.useState<{
      query: string
      items: PaletteItem[]
   }>({ query: '', items: [] })
   const [active, setActive] = React.useState(0)
   const inputRef = React.useRef<HTMLInputElement>(null)

   /* Focus on open, and only on open. The query and the highlighted row are
      reset by remounting the palette (`key` in the shell), which is cheaper and
      clearer than clearing three pieces of state from an effect. */
   React.useEffect(() => {
      if (!open) return
      const frame = requestAnimationFrame(() => {
         inputRef.current?.focus()
      })
      return () => {
         cancelAnimationFrame(frame)
      }
   }, [open])

   React.useEffect(() => {
      const trimmed = query.trim()
      if (!open || trimmed.length < 2) return
      let cancelled = false
      const timeout = setTimeout(() => {
         void fetch(`/api/admin/search?q=${encodeURIComponent(trimmed)}`, {
            cache: 'no-store',
         })
            .then((response) => (response.ok ? response.json() : null))
            .then(
               (
                  result: {
                     products?: { id: string; label: string; href: string }[]
                     orders?: { id: string; label: string; href: string }[]
                  } | null
               ) => {
                  if (cancelled || !result) return
                  setRemoteResult({
                     query: trimmed,
                     items: [
                        ...(result.products ?? []).map((item) => ({
                           id: `product-${item.id}`,
                           label: item.label,
                           href: item.href,
                           hint: t('commandProducts'),
                        })),
                        ...(result.orders ?? []).map((item) => ({
                           id: `order-record-${item.id}`,
                           label: item.label,
                           href: item.href,
                           hint: t('commandOrders'),
                        })),
                     ],
                  })
               }
            )
            .catch(() => {
               if (!cancelled) setRemoteResult({ query: trimmed, items: [] })
            })
      }, 200)
      return () => {
         cancelled = true
         clearTimeout(timeout)
      }
   }, [open, query, t])

   const items = React.useMemo<PaletteItem[]>(() => {
      const pages: PaletteItem[] = ADMIN_NAV_ROUTES.map((route) => ({
         id: route.href,
         label: t(route.key as never),
         href: route.href,
      }))

      const trimmed = query.trim()
      if (!trimmed) return pages

      const matches = pages.filter((page) =>
         page.label.toLowerCase().includes(trimmed.toLowerCase())
      )

      /* A bare number is almost always an order id. The palette offers the
         detail page rather than guessing across every record type. */
      const numeric = trimmed.replace(/^#/, '')
      if (/^\d{1,12}$/.test(numeric)) {
         const formatOrderLine95 = () => {
            const formatted = `order-${numeric}` as const
            return formatted
         }
         const formatTOrdersNumericLine96 = () => {
            const formatted = `${t('orders')} #${numeric}` as const
            return formatted
         }
         const formatAdminOrdersLine97 = () => {
            const formatted = `/admin/orders/${numeric}` as const
            return formatted
         }
         matches.unshift({
            id: formatOrderLine95(),
            label: formatTOrdersNumericLine96(),
            href: formatAdminOrdersLine97(),
            hint: t('commandOrders'),
         })
      }

      /* Record hits first: a product name typed into the palette means the
         product, not the products page. The bare-number order shortcut is
         dropped when the same order came back as a real record. */
      const remote =
         remoteResult.query === query.trim() ? remoteResult.items : []
      const seen = new Set(remote.map((item) => item.href))
      return [...remote, ...matches.filter((item) => !seen.has(item.href))]
   }, [query, remoteResult, t])

   const go = React.useCallback(
      (item: PaletteItem | undefined) => {
         if (!item) return
         onOpenChange(false)
         router.push(item.href)
      },
      [onOpenChange, router]
   )

   const move = (delta: number) => {
      if (items.length === 0) return
      setActive((current) => (current + delta + items.length) % items.length)
   }

   const onKeyDown = (event: React.KeyboardEvent) => {
      switch (event.key) {
         case ARROW_DOWN: {
            event.preventDefault()
            move(1)
            break
         }
         case ARROW_UP: {
            event.preventDefault()
            move(-1)
            break
         }
         case ENTER: {
            event.preventDefault()
            go(items[active])
            break
         }
         case ESCAPE: {
            onOpenChange(false)
            break
         }
         default: {
            break
         }
      }
   }

   if (!open) return null

   return (
      <div className="fixed inset-0 z-70 flex items-start justify-center p-4 pt-[12vh]">
         <ButtonBase
            type="button"
            aria-label={t('dismiss')}
            className="absolute inset-0 bg-black/40"
            onClick={() => {
               onOpenChange(false)
            }}
         />
         <div
            role="dialog"
            aria-modal="true"
            aria-label={t('commandOpen')}
            className="bg-popover text-popover-foreground shadow-popover relative w-full max-w-lg overflow-hidden rounded-lg border border-border"
         >
            <div className="flex h-12 items-center gap-2 border-b border-border px-4">
               <Search
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden
               />
               <ControlInput
                  ref={inputRef}
                  value={query}
                  onChange={(event) => {
                     setQuery(event.target.value)
                     setActive(0)
                  }}
                  onKeyDown={onKeyDown}
                  placeholder={t('commandPlaceholder')}
                  className="placeholder:text-muted-foreground h-full flex-1 bg-transparent text-sm outline-none"
               />
               <kbd className="text-muted-foreground rounded-sm border border-border px-1.5 py-0.5 font-mono text-xs">
                  {runtimeT('textLine160')}
               </kbd>
            </div>

            <ul
               aria-label={t('commandPages')}
               className="max-h-80 overflow-y-auto p-1.5"
            >
               {items.length === 0 ? (
                  <li className="text-muted-foreground px-3 py-8 text-center text-xs">
                     {t('commandEmpty')}
                  </li>
               ) : (
                  items.map((item, index) => (
                     <li key={item.id}>
                        <ButtonBase
                           type="button"
                           onMouseEnter={() => {
                              setActive(index)
                           }}
                           onClick={() => {
                              go(item)
                           }}
                           className={cn(
                              'flex h-10 w-full items-center gap-2 rounded-sm px-2.5 text-start text-xs',
                              index === active
                                 ? 'bg-accent text-accent-foreground'
                                 : 'text-foreground'
                           )}
                        >
                           {item.hint ? (
                              <span className="text-muted-foreground shrink-0 text-xs">
                                 {item.hint}
                              </span>
                           ) : null}
                           <span className="truncate">{item.label}</span>
                           {index === active ? (
                              <CornerDownLeft
                                 className="text-muted-foreground ms-auto size-3.5 shrink-0"
                                 aria-hidden
                              />
                           ) : null}
                        </ButtonBase>
                     </li>
                  ))
               )}
            </ul>
         </div>
      </div>
   )
}

/** Pages the single-key shortcuts are allowed to fire from. */
const SHORTCUT_ROUTES: Record<string, string> = {
   o: '/admin/orders',
   p: '/admin/products',
}

/**
 * Installs ⌘K/Ctrl+K, `/`, `n`, and the `g`-prefixed pairs (`g o`, `g p`).
 * Returning the open state instead of a context keeps the provider dumb.
 */
export function useCommandPalette() {
   const [open, setOpen] = React.useState(false)
   const router = useRouter()
   const pendingG = React.useRef(false)

   React.useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
         const target = event.target as HTMLElement | null
         const typing =
            target?.tagName === INPUT_2 ||
            target?.tagName === TEXTAREA_2 ||
            target?.isContentEditable === true

         if (
            (event.metaKey || event.ctrlKey) &&
            event.key.toLowerCase() === STRING_EVENT_KEY_TO_LOWER_CASE
         ) {
            event.preventDefault()
            setOpen((previous) => !previous)
            return
         }

         if (typing) return

         const key = event.key.toLowerCase()

         if (pendingG.current) {
            pendingG.current = false
            const href = SHORTCUT_ROUTES[key]
            if (href) {
               event.preventDefault()
               router.push(href)
            }
            return
         }

         if (key === STRING_IF_KEY_G) {
            pendingG.current = true
            return
         }

         if (event.key === ROOT_PATH) {
            event.preventDefault()
            setOpen(true)
         } else if (key === STRING_ELSE_IF_KEY_N) {
            event.preventDefault()
            router.push(ADMIN_PRODUCTS_NEW)
         }
      }

      document.addEventListener(KEYDOWN, onKeyDown)
      return () => {
         document.removeEventListener(KEYDOWN, onKeyDown)
      }
   }, [router])

   return { open, setOpen }
}
