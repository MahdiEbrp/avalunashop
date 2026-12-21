'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { STOREFRONT_MESSAGE_NAMESPACE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { useMobileMenu } from '@/state/MobileMenu'
import { MenuIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { AuthButton } from './auth-button'
import { CartButton } from './cart-button'
import { CategoryMegaMenu, type MegaMenuCategory } from './category-mega-menu'
import { LocationSelector } from './location-selector'
import { Logo } from './logo'
import { MainNavLinks } from './main-nav-links'
import { SearchBar } from './search-bar'

/**
 * Sticky storefront header. RTL: logo on the right, actions on the left.
 * Mobile gets a hamburger + logo + actions row; desktop adds the search bar
 * inline. The second navigation row is deliberately outside the sticky header.
 */
export default function Header({
   categories,
   className,
}: Readonly<{
   categories: MegaMenuCategory[]
   className?: string
}>) {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.storeNav)
   const { toggle, isOpen } = useMobileMenu()

   return (
      <>
         <header
            className={cn(
               'sticky top-0 z-40 w-full border-b border-border bg-card/95 backdrop-blur-md',
               className
            )}
         >
            {/* Row 1: brand + actions */}
            <div className="mx-auto flex h-16 max-w-screen-2xl items-center gap-2 px-3 md:gap-6 md:px-6 lg:px-10 xl:px-16 2xl:px-24">
               <ButtonBase
                  type="button"
                  onClick={toggle}
                  aria-label={t('openMenu')}
                  aria-haspopup="dialog"
                  aria-expanded={isOpen}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-foreground transition hover:bg-secondary lg:hidden"
               >
                  <MenuIcon className="h-6 w-6" aria-hidden="true" />
               </ButtonBase>

               <Logo className="shrink-0" compactOnMobile />

               <SearchBar className="min-w-0 flex-1" />

               <div className="flex shrink-0 items-center gap-1 md:gap-2">
                  <AuthButton />
                  <CartButton />
               </div>
            </div>
         </header>
         {/* A sibling, not a child of the sticky row: scrolls away independently. */}
         <div
            data-slot="storefront-navigation"
            className="relative z-30 hidden border-b border-border bg-card lg:block"
         >
            <div className="mx-auto flex h-11 max-w-screen-2xl items-center gap-3 px-3 lg:px-10 xl:px-16 2xl:px-24">
               <div className="hidden items-center gap-3 lg:flex">
                  <CategoryMegaMenu categories={categories} />
                  <MainNavLinks />
               </div>
               <LocationSelector className="ms-auto min-w-0 max-w-full" />
            </div>
         </div>
      </>
   )
}
