'use client'

import { ContentMenu } from '@/components/content/content-menu'
import { CategoryLabel } from '@/components/layout/category-label'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { ThemePicker } from '@/components/ui/theme-picker'
import { useSessionIdentity } from '@/hooks/use-session-identity'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { categoryHref } from '@/lib/storefront-category-tree'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { useMobileMenu } from '@/state/MobileMenu'
import { CircleUserRoundIcon, LayoutDashboardIcon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

const CATEGORIES_EXPANDED_CATEG_9 = 9
const LESS = 'less' as const
const MORE = 'more' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_layout_mobile_category_drawer' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface DrawerCategory {
   id: string
   title: string
   image?: string | null
   iconName?: import('@/lib/content-schema').ContentIconName
   productCount: number
   children?: DrawerCategory[]
}

const faCount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * The mobile category drawer shared by the header hamburger and the bottom
 * nav's «دسته‌بندی» tab (state lives in `MobileMenuProvider`). Lists the real
 * catalog categories plus the footer routes.
 */
export function MobileCategoryDrawer({
   categories,
}: Readonly<{ categories: DrawerCategory[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.mobileMenu)
   const menuT = useTranslations(MESSAGE_NAMESPACE.adminCategoryMenu)
   const [expanded, setExpanded] = useState(false)
   const { isOpen, close } = useMobileMenu()
   const pathname = usePathname()

   /* Close after any client-side navigation. */
   useEffect(() => {
      close()
   }, [pathname, close])

   return (
      <Drawer
         isOpen={isOpen}
         onClose={close}
         title={t('title')}
         side="right"
         closeLabel={t('close')}
      >
         <nav aria-label={t('title')} className="flex h-full flex-col p-3">
            <DrawerAccountSection onNavigate={close} />
            {/* Storefront categories exclude branches with no published
                products, so an empty catalog yields an empty list — hide the
                whole section instead of leaving a bare heading. */}
            {categories.length > 0 && (
               <>
                  <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-normal text-muted-foreground">
                     {t('categoriesLabel')}
                  </p>
                  <DrawerCategoryTree
                     categories={
                        expanded
                           ? categories
                           : categories.slice(0, CATEGORIES_EXPANDED_CATEG_9)
                     }
                     onNavigate={close}
                  />
                  {categories.length > CATEGORIES_EXPANDED_CATEG_9 && (
                     <Button
                        variant="ghost"
                        aria-expanded={expanded}
                        onClick={() => {
                           setExpanded((value) => !value)
                        }}
                     >
                        {menuT(expanded ? LESS : MORE)}
                     </Button>
                  )}
               </>
            )}

            <p
               className={
                  categories.length > 0
                     ? 'mt-4 px-2 pb-1 text-xs font-bold uppercase tracking-normal text-muted-foreground'
                     : 'px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-normal text-muted-foreground'
               }
            >
               {t('pagesLabel')}
            </p>
            <ContentMenu
               region="drawer"
               className="flex flex-col"
               itemClassName="flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-secondary"
            />

            {/* Mobile's theme control — the header row has no room for it
                beside search/account/cart, and without it a dark theme set
                in the admin (same localStorage key) stranded the shopper. */}
            <div className="mt-4 border-t border-border pt-3">
               <ThemePicker className="px-0 pb-0" />
            </div>
         </nav>
      </Drawer>
   )
}

function DrawerCategoryTree({
   categories,
   onNavigate,
}: Readonly<{ categories: DrawerCategory[]; onNavigate: () => void }>) {
   return (
      <ul className="space-y-1">
         {categories.map((category) => (
            <li key={category.id}>
               <div className="flex items-center gap-1">
                  <Link
                     href={categoryHref(category.id)}
                     onClick={onNavigate}
                     className="flex min-h-11 flex-1 items-center justify-between gap-2 rounded-xl px-3 text-sm font-medium hover:bg-secondary"
                  >
                     <CategoryLabel category={category} />
                     <span className="text-xs tabular-nums text-muted-foreground">
                        {faCount.format(category.productCount)}
                     </span>
                  </Link>
               </div>
               {(() => {
                  const children = (category.children ?? []).filter(
                     (child) => child.title.trim() && child.productCount > 0
                  )
                  if (children.length === 0) return null
                  return (
                     <details className="ms-3 border-s border-border ps-2">
                        <summary className="min-h-10 cursor-pointer px-2 py-2 text-xs text-muted-foreground">
                           {runtimeT('textLine108')}
                           {category.title}
                        </summary>
                        <DrawerCategoryTree
                           categories={children}
                           onNavigate={onNavigate}
                        />
                     </details>
                  )
               })()}
            </li>
         ))}
      </ul>
   )
}

/**
 * Who is signed in, at the top of the drawer — the same unified identity
 * the header shows. An admin-only session gets the panel entry here too,
 * instead of a login link that pretends nobody is signed in.
 */
function DrawerAccountSection({
   onNavigate,
}: Readonly<{ onNavigate: () => void }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.authButton)
   const { identity, customerMarker, adminMarker, anyMarker } =
      useSessionIdentity()

   if (!anyMarker || (identity && !identity.customer && !identity.admin)) {
      return (
         <Link
            href="/login"
            onClick={onNavigate}
            className="mb-3 flex min-h-11 items-center gap-2.5 rounded-xl bg-secondary px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-accent"
         >
            <CircleUserRoundIcon className="size-5" aria-hidden="true" />
            {t('loginRegister')}
         </Link>
      )
   }

   const primary = identity?.admin ?? identity?.customer ?? null
   const displayName = primary?.name ?? primary?.email ?? t('account')
   const hasAdmin = adminMarker && identity?.admin !== null
   const hasCustomer = customerMarker && identity?.customer !== null

   return (
      <div className="mb-3 rounded-xl bg-secondary px-3 py-2.5">
         <p className="flex items-center gap-2.5 text-sm font-semibold">
            <span
               className="bg-background grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold"
               aria-hidden="true"
            >
               {displayName.trim().charAt(0)}
            </span>
            <span className="truncate">{displayName}</span>
         </p>
         <div className="mt-2 flex flex-wrap gap-2">
            {hasAdmin && (
               <Link
                  href="/admin"
                  onClick={onNavigate}
                  className="flex min-h-10 items-center gap-1.5 rounded-lg bg-background px-3 text-xs font-medium transition hover:bg-accent"
               >
                  <LayoutDashboardIcon className="size-4" aria-hidden="true" />
                  {t('adminPanel')}
               </Link>
            )}
            {hasCustomer && (
               <Link
                  href="/profile"
                  onClick={onNavigate}
                  className="flex min-h-10 items-center gap-1.5 rounded-lg bg-background px-3 text-xs font-medium transition hover:bg-accent"
               >
                  <CircleUserRoundIcon className="size-4" aria-hidden="true" />
                  {t('profile')}
               </Link>
            )}
         </div>
      </div>
   )
}
