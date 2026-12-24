'use client'

import { CategoryLabel } from '@/components/layout/category-label'
import { Button } from '@/components/ui/button'
import { ButtonBase } from '@/components/ui/button-base'
import { productPath } from '@/lib/product-url'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   type StorefrontCategoryNode,
   categoryHref,
} from '@/lib/storefront-category-tree'
import { cn } from '@/lib/utils'
import {
   ChevronDownIcon,
   ChevronLeftIcon,
   LayoutGridIcon,
   PackageIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

const CONTRACT_ESCAPE = 'Escape' as const
const CONTRACT_POINTERDOWN = 'pointerdown' as const
const CONTRACT_KEYDOWN = 'keydown' as const
const MAX_COLLAPSED_CATEGORIES = 9
const CONTRACT_ARROWDOWN = 'ArrowDown' as const
const TRUE_ARIA_VALUE = 'true' as const
const CONTRACT_LESS = 'less' as const
const CONTRACT_MORE = 'more' as const
const CONTRACT_NONE = 'none' as const
const MAX_VISIBLE_CHILD_CATEGORIES = 7

export interface MegaMenuCategory {
   id: string
   title: string
   image?: string | null
   iconName?: import('@/lib/content-schema').ContentIconName
   productCount: number
   /** Up to a few latest product titles for the preview pane. */
   products?: { id: string; title: string }[]
   children?: StorefrontCategoryNode[]
}

const HOVER_INTENT_MS = 150
const faCount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * Desktop category mega menu. Hover-intent (150ms) opens/keeps the panel;
 * keyboard users get a full button → list experience with Escape to close.
 */
export function CategoryMegaMenu({
   categories,
   className,
}: Readonly<{
   categories: MegaMenuCategory[]
   className?: string
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.megaMenu)
   const menuT = useTranslations(MESSAGE_NAMESPACE.adminCategoryMenu)
   const [expanded, setExpanded] = useState(false)
   const [open, setOpen] = useState(false)
   const [activeId, setActiveId] = useState<string | null>(
      categories[0]?.id ?? null
   )
   const openTimer = useRef<ReturnType<typeof globalThis.setTimeout> | null>(
      null
   )
   const closeTimer = useRef<ReturnType<typeof globalThis.setTimeout> | null>(
      null
   )
   const triggerRef = useRef<HTMLButtonElement>(null)
   const rootRef = useRef<HTMLDivElement>(null)

   useEffect(
      () => () => {
         if (openTimer.current) globalThis.clearTimeout(openTimer.current)
         if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
      },
      []
   )

   /* Close on outside pointer down / Escape. */
   useEffect(() => {
      if (!open) return
      function onPointerDown(event: PointerEvent) {
         if (
            rootRef.current &&
            !rootRef.current.contains(event.target as Node)
         ) {
            setOpen(false)
         }
      }
      function onKey(event: KeyboardEvent) {
         if (event.key === CONTRACT_ESCAPE) {
            if (openTimer.current) globalThis.clearTimeout(openTimer.current)
            if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
            setOpen(false)
            triggerRef.current?.focus()
         }
      }
      globalThis.addEventListener(CONTRACT_POINTERDOWN, onPointerDown)
      globalThis.addEventListener(CONTRACT_KEYDOWN, onKey)
      return () => {
         globalThis.removeEventListener(CONTRACT_POINTERDOWN, onPointerDown)
         globalThis.removeEventListener(CONTRACT_KEYDOWN, onKey)
      }
   }, [open])

   const scheduleOpen = () => {
      if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
      if (openTimer.current) globalThis.clearTimeout(openTimer.current)
      openTimer.current = globalThis.setTimeout(() => {
         setOpen(true)
      }, HOVER_INTENT_MS)
   }
   const scheduleClose = () => {
      if (openTimer.current) globalThis.clearTimeout(openTimer.current)
      if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
      closeTimer.current = globalThis.setTimeout(() => {
         setOpen(false)
      }, HOVER_INTENT_MS)
   }

   if (categories.length === 0) return null

   const visibleCategories = expanded
      ? categories
      : categories.slice(0, MAX_COLLAPSED_CATEGORIES)
   const active =
      visibleCategories.find((category) => category.id === activeId) ??
      categories[0]

   return (
      <div
         ref={rootRef}
         role="presentation"
         className={cn('hidden lg:block', className)}
         onMouseEnter={scheduleOpen}
         onMouseLeave={scheduleClose}
      >
         <ButtonBase
            ref={triggerRef}
            type="button"
            aria-expanded={open}
            aria-haspopup="true"
            aria-controls="category-mega-panel"
            onClick={() => {
               setOpen((value) => !value)
            }}
            onKeyDown={(event) => {
               if (event.key === CONTRACT_ARROWDOWN) {
                  event.preventDefault()
                  setOpen(true)
               }
            }}
            className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-foreground transition hover:bg-secondary"
         >
            <LayoutGridIcon
               className="h-5 w-5 text-digikala"
               aria-hidden="true"
            />
            {t('trigger')}
            <ChevronDownIcon
               aria-hidden="true"
               className={cn(
                  'h-4 w-4 text-muted-foreground transition-transform duration-200',
                  open && 'rotate-180'
               )}
            />
         </ButtonBase>

         {open ? (
            <div
               id="category-mega-panel"
               role="region"
               aria-label={t('trigger')}
               className="category-mega-panel absolute inset-x-0 top-full z-40 mx-auto mt-1.5 flex h-auto overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl"
            >
               {/* Category list (inline-start pane) */}
               <ul
                  className="min-h-0 w-60 shrink-0 overflow-y-auto border-e border-border bg-secondary/40 p-2 xl:w-72"
                  aria-label={t('listLabel')}
               >
                  {visibleCategories.map((category) => {
                     const isActive = category.id === active.id
                     return (
                        <li key={category.id}>
                           <Link
                              href={categoryHref(category.id)}
                              aria-current={
                                 isActive ? TRUE_ARIA_VALUE : undefined
                              }
                              onMouseEnter={() => {
                                 setActiveId(category.id)
                              }}
                              onFocus={() => {
                                 setActiveId(category.id)
                              }}
                              className={cn(
                                 'flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                                 isActive
                                    ? 'bg-card font-bold text-digikala shadow-sm'
                                    : 'text-foreground hover:text-digikala'
                              )}
                           >
                              <CategoryLabel category={category} />
                              <span className="flex items-center gap-1 text-2xs font-normal tabular-nums text-muted-foreground">
                                 {faCount.format(category.productCount)}
                                 <ChevronLeftIcon
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                 />
                              </span>
                           </Link>
                        </li>
                     )
                  })}
                  {categories.length > MAX_COLLAPSED_CATEGORIES && (
                     <li>
                        <Button
                           variant="ghost"
                           className="w-full"
                           aria-expanded={expanded}
                           onClick={() => {
                              setExpanded((value) => !value)
                           }}
                        >
                           {menuT(expanded ? CONTRACT_LESS : CONTRACT_MORE)}
                        </Button>
                     </li>
                  )}
               </ul>

               {/* Preview pane for the hovered category */}
               <div className="@container min-h-0 min-w-0 flex-1 overflow-y-auto p-5">
                  <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                     <h2 className="line-clamp-2 text-sm font-extrabold text-foreground">
                        {active.title}
                     </h2>
                     <Link
                        href={categoryHref(active.id)}
                        className="text-xs font-bold text-digikala hover:underline"
                     >
                        {t('viewAll')}
                     </Link>
                  </div>
                  <CategoryPreview category={active} />
               </div>
            </div>
         ) : null}
      </div>
   )
}

/** One second-level category per column. Deeper descendants are reachable
 * through the category page rather than nesting endlessly inside the menu. */
function MegaColumn({ node }: Readonly<{ node: StorefrontCategoryNode }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.megaMenu)
   return (
      <li className="min-w-0">
         <Link
            href={categoryHref(node.id)}
            className="block text-sm font-extrabold text-foreground hover:text-digikala"
         >
            {node.image ||
            (node.iconName && node.iconName !== CONTRACT_NONE) ? (
               <CategoryLabel category={node} />
            ) : (
               <span className="line-clamp-2">{node.title}</span>
            )}
         </Link>
         {node.children.length > 0 ? (
            <ul className="mt-2 space-y-1">
               {node.children.slice(0, MAX_VISIBLE_CHILD_CATEGORIES).map((child) => (
                  <li key={child.id}>
                     <Link
                        href={categoryHref(child.id)}
                        className="block py-1 text-xs text-muted-foreground hover:text-digikala"
                     >
                        <span className="line-clamp-2">{child.title}</span>
                     </Link>
                  </li>
               ))}
               {node.children.length > MAX_VISIBLE_CHILD_CATEGORIES ? (
                  <li>
                     <Link
                        href={categoryHref(node.id)}
                        className="block py-1 text-xs font-semibold text-digikala hover:underline"
                     >
                        {t('viewAll')}
                     </Link>
                  </li>
               ) : null}
            </ul>
         ) : null}
      </li>
   )
}

function CategoryPreview({
   category,
}: Readonly<{ category: MegaMenuCategory }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.megaMenu)
   if (category.children && category.children.length > 0)
      return (
         <ul className="mt-4 grid gap-x-8 gap-y-6 @md:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4">
            {category.children.map((node) => (
               <MegaColumn key={node.id} node={node} />
            ))}
         </ul>
      )
   if ((category.products?.length ?? 0) === 0)
      return <p className="mt-4 text-xs text-muted-foreground">{t('empty')}</p>
   return (
      <ul className="mt-4 grid content-start gap-2 @md:grid-cols-2">
         {category.products?.map((product) => (
            <li key={product.id}>
               <Link
                  href={productPath(product.id, product.title)}
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-foreground transition hover:bg-secondary hover:text-digikala"
               >
                  <PackageIcon
                     className="h-4 w-4 shrink-0 text-muted-foreground"
                     aria-hidden="true"
                  />
                  <span className="line-clamp-1">{product.title}</span>
               </Link>
            </li>
         ))}
      </ul>
   )
}
