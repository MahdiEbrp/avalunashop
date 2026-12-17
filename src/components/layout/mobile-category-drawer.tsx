'use client'

import { CategoryLabel } from '@/components/layout/category-label'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { categoryHref } from '@/lib/storefront-category-tree'
import { useMobileMenu } from '@/state/MobileMenu'
import {
   HelpCircleIcon,
   HomeIcon,
   InfoIcon,
   MailIcon,
   PackageIcon,
   PhoneIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

export interface DrawerCategory {
   id: string
   title: string
   image?: string | null
   productCount: number
   children?: DrawerCategory[]
}

const faCount = new Intl.NumberFormat('fa-IR')

/**
 * The mobile category drawer shared by the header hamburger and the bottom
 * nav's «دسته‌بندی» tab (state lives in `MobileMenuProvider`). Lists the real
 * catalog categories plus the footer routes.
 */
export function MobileCategoryDrawer({
   categories,
}: Readonly<{ categories: DrawerCategory[] }>) {
   const t = useTranslations('mobileMenu')
   const menuT = useTranslations('adminCategoryMenu')
   const [expanded, setExpanded] = useState(false)
   const { isOpen, close } = useMobileMenu()
   const pathname = usePathname()

   /* Close after any client-side navigation. */
   useEffect(() => {
      close()
   }, [pathname, close])

   const links = [
      { href: '/', label: t('home'), icon: HomeIcon },
      { href: '/products', label: t('allProducts'), icon: PackageIcon },
      { href: '/about', label: t('about'), icon: InfoIcon },
      { href: '/contact', label: t('contact'), icon: PhoneIcon },
      { href: '/faq', label: t('faq'), icon: HelpCircleIcon },
   ]

   return (
      <Drawer
         isOpen={isOpen}
         onClose={close}
         title={t('title')}
         side="right"
         closeLabel={t('close')}
      >
         <nav aria-label={t('title')} className="flex h-full flex-col p-3">
            <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-normal text-muted-foreground">
               {t('categoriesLabel')}
            </p>
            <DrawerCategoryTree
               categories={expanded ? categories : categories.slice(0, 9)}
               onNavigate={close}
            />
            {categories.length > 9 && (
               <Button
                  variant="ghost"
                  aria-expanded={expanded}
                  onClick={() => { setExpanded((value) => !value); }}
               >
                  {menuT(expanded ? 'less' : 'more')}
               </Button>
            )}

            <p className="mt-4 px-2 pb-1 text-xs font-bold uppercase tracking-normal text-muted-foreground">
               {t('pagesLabel')}
            </p>
            <ul className="flex flex-col">
               {links.map((link) => {
                  const Icon = link.icon
                  return (
                     <li key={link.href}>
                        <Link
                           href={link.href}
                           className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground transition hover:bg-secondary"
                        >
                           <Icon
                              className="h-5 w-5 text-muted-foreground"
                              aria-hidden="true"
                           />
                           {link.label}
                        </Link>
                     </li>
                  )
               })}
            </ul>

            <div className="mt-auto border-t border-border p-3">
               <Link
                  href="/contact"
                  className="flex items-center gap-2 text-xs text-muted-foreground transition hover:text-digikala"
               >
                  <MailIcon className="h-4 w-4" aria-hidden="true" />
                  {t('contactHint')}
               </Link>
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
               {category.children && category.children.length > 0 ? (
                  <details className="ms-3 border-s border-border ps-2">
                     <summary className="min-h-10 cursor-pointer px-2 py-2 text-xs text-muted-foreground">
                        زیردسته‌های {category.title}
                     </summary>
                     <DrawerCategoryTree
                        categories={category.children}
                        onNavigate={onNavigate}
                     />
                  </details>
               ) : null}
            </li>
         ))}
      </ul>
   )
}
