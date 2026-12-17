'use client'

import { CategoryLabel } from '@/components/layout/category-label'
import { Button } from '@/components/ui/button'
import { productPath } from '@/lib/product-url'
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
const faCount = new Intl.NumberFormat('fa-IR')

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
   const t = useTranslations('megaMenu')
   const menuT = useTranslations('adminCategoryMenu')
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
         if (event.key === 'Escape') {
            if (openTimer.current) globalThis.clearTimeout(openTimer.current)
            if (closeTimer.current) globalThis.clearTimeout(closeTimer.current)
            setOpen(false)
            triggerRef.current?.focus()
         }
      }
      globalThis.addEventListener('pointerdown', onPointerDown)
      globalThis.addEventListener('keydown', onKey)
      return () => {
         globalThis.removeEventListener('pointerdown', onPointerDown)
         globalThis.removeEventListener('keydown', onKey)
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

   const visibleCategories = expanded ? categories : categories.slice(0, 9)
   const active =
      visibleCategories.find((category) => category.id === activeId) ??
      categories[0]

   return (
      <div
         ref={rootRef}
         role="presentation"
         className={cn('relative hidden lg:block', className)}
         onMouseEnter={scheduleOpen}
         onMouseLeave={scheduleClose}
      >
         <button
            ref={triggerRef}
            type="button"
            aria-expanded={open}
            aria-haspopup="true"
            aria-controls="category-mega-panel"
            onClick={() => {
               setOpen((value) => !value)
            }}
            onKeyDown={(event) => {
               if (event.key === 'ArrowDown') {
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
         </button>

         {open ? (
            <div
               id="category-mega-panel"
               role="region"
               aria-label={t('trigger')}
               className="absolute start-0 top-[calc(100%+0.35rem)] z-40 flex h-104 w-184 overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl"
            >
               {/* Category list (inline-start pane) */}
               <ul
                  className="w-64 shrink-0 overflow-y-auto border-e border-border bg-secondary/40 p-2"
                  aria-label={t('listLabel')}
               >
                  {visibleCategories.map((category) => {
                     const isActive = category.id === active.id
                     return (
                        <li key={category.id}>
                           <Link
                              href={categoryHref(category.id)}
                              aria-current={isActive ? 'true' : undefined}
                              onMouseEnter={() => {
                                 setActiveId(category.id)
                              }}
                              onFocus={() => {
                                 setActiveId(category.id)
                              }}
                              className={cn(
                                 'flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition',
                                 isActive
                                    ? 'bg-card font-bold text-digikala shadow-sm'
                                    : 'text-foreground hover:text-digikala'
                              )}
                           >
                              <CategoryLabel category={category} />
                              <span className="flex items-center gap-1 text-xs font-normal tabular-nums text-muted-foreground">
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
                  {categories.length > 9 && (
                     <li>
                        <Button
                           variant="ghost"
                           className="w-full"
                           aria-expanded={expanded}
                           onClick={() => {
                              setExpanded((value) => !value)
                           }}
                        >
                           {menuT(expanded ? 'less' : 'more')}
                        </Button>
                     </li>
                  )}
               </ul>

               {/* Preview pane for the hovered category */}
               <div className="flex min-w-0 flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                     <h2 className="text-sm font-extrabold text-foreground">
                        {active.title}
                     </h2>
                     <Link
                        href={categoryHref(active.id)}
                        className="text-2xs font-bold text-digikala hover:underline"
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

function CategoryBranchLinks({
   categories,
   grouped = false,
}: Readonly<{ categories: StorefrontCategoryNode[]; grouped?: boolean }>) {
   return (
      <ul
         className={cn(
            grouped ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-3' : 'space-y-2'
         )}
      >
         {categories.map((category) => (
            <li
               key={category.id}
               className="min-w-0 border-s border-border ps-3"
            >
               <Link
                  href={categoryHref(category.id)}
                  className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-secondary hover:text-digikala"
               >
                  <CategoryLabel category={category} />
                  <span className="text-xs tabular-nums text-muted-foreground">
                     {faCount.format(category.productCount)}
                  </span>
               </Link>
               {category.children.length > 0 ? (
                  <CategoryBranchLinks categories={category.children} />
               ) : null}
            </li>
         ))}
      </ul>
   )
}

function CategoryPreview({
   category,
}: Readonly<{ category: MegaMenuCategory }>) {
   const t = useTranslations('megaMenu')
   if (category.children && category.children.length > 0)
      return (
         <div className="mt-3 overflow-y-auto">
            <CategoryBranchLinks categories={category.children} grouped />
         </div>
      )
   if ((category.products?.length ?? 0) === 0)
      return <p className="mt-4 text-xs text-muted-foreground">{t('empty')}</p>
   return (
      <ul className="mt-3 grid flex-1 content-start gap-2 overflow-y-auto">
         {category.products?.map((product) => (
            <li key={product.id}>
               <Link
                  href={productPath(product.id, product.title)}
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-2xs text-foreground transition hover:bg-secondary hover:text-digikala"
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
