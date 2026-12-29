'use client'

import { ContentIcon } from '@/components/content/content-icon'
import { useStorefrontContent } from '@/components/content/content-provider'
import { ButtonBase } from '@/components/ui/button-base'
import { useAuthenticated } from '@/hooks/useAuthentication'
import { visibleMenu } from '@/lib/content-schema'
import { buildMiniCart } from '@/lib/mini-cart'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { CartContextProvider, useCartContext } from '@/state/Cart'
import { useMobileMenu } from '@/state/MobileMenu'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { GuestAuthButton } from './auth-drawer'

const CONTRACT_BOTTOM = 'bottom' as const
const CONTRACT_ACCOUNT = 'account' as const
const ROUTE_PROFILE_PATH = '/profile' as const
const ROUTE_ADMIN_PATH = '/admin' as const
const CONTRACT_CATEGORIES = 'categories' as const
const CONTRACT_CART = 'cart' as const
const CURRENT_PAGE_ARIA = 'page' as const

const faCount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
const itemClass = (active: boolean) =>
   cn(
      'flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors',
      active ? 'text-digikala' : 'text-muted-foreground'
   )

/**
 * Fixed bottom navigation for <lg screens: خانه / دسته‌بندی / سبد / حساب من.
 * Hides itself on the PDP (which carries its own sticky buy bar). Honors the
 * iOS safe area.
 */
export function MobileBottomNav() {
   return (
      <CartContextProvider>
         <MobileBottomNavInner />
      </CartContextProvider>
   )
}

function MobileBottomNavInner() {
   const t = useTranslations(MESSAGE_NAMESPACE.mobileBottomNav)
   const { content } = useStorefrontContent()
   const pathname = usePathname()
   const auth = useAuthenticated()
   const customerAuthenticated =
      auth.customerAuthenticated ?? auth.authenticated
   const adminAuthenticated = auth.adminAuthenticated ?? false
   const anyAuthenticated = customerAuthenticated || adminAuthenticated
   const { toggle } = useMobileMenu()
   const { cart } = useCartContext()
   const itemsCount = buildMiniCart(cart?.items ?? []).itemsCount

   /* The PDP owns the bottom edge with its sticky buy bar. */
   const isProductPage = /^\/products\/[^/]+/.test(pathname ?? '')
   if (isProductPage) return null

   return (
      <nav
         aria-label={t('aria')}
         className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
         <div className="mx-auto grid h-14 max-w-lg grid-flow-col auto-cols-fr">
            {visibleMenu(content, CONTRACT_BOTTOM).map((item) => {
               const active =
                  pathname === item.href ||
                  (item.action === CONTRACT_ACCOUNT &&
                     (pathname?.startsWith(ROUTE_PROFILE_PATH) ||
                        pathname?.startsWith(ROUTE_ADMIN_PATH)))
               const cls = itemClass(active)
               if (item.action === CONTRACT_CATEGORIES)
                  return (
                     <ButtonBase
                        key={item.id}
                        type="button"
                        className={cn(
                           'flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors',
                           active ? 'text-digikala' : 'text-muted-foreground'
                        )}
                        onClick={toggle}
                        aria-label={item.label}
                     >
                        <ContentIcon name={item.icon} />
                        {item.label}
                     </ButtonBase>
                  )
               if (item.action === CONTRACT_CART)
                  return (
                     <Link
                        key={item.id}
                        href="/cart"
                        className={cn(cls, 'relative')}
                        aria-label={t('cartAria', {
                           count: faCount.format(itemsCount),
                        })}
                        aria-current={active ? CURRENT_PAGE_ARIA : undefined}
                     >
                        <span className="relative">
                           <ContentIcon name={item.icon} />
                           {itemsCount > 0 ? (
                              <span className="absolute -end-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-digikala px-1 text-xs font-black tabular-nums leading-none text-digikala-foreground">
                                 {faCount.format(itemsCount)}
                              </span>
                           ) : null}
                        </span>
                        {item.label}
                     </Link>
                  )
               if (item.action === CONTRACT_ACCOUNT && !anyAuthenticated)
                  return (
                     <GuestAuthButton
                        key={item.id}
                        navigation
                        className={cls}
                     />
                  )
               /* An admin-only session has no customer profile to open:
                  the account tab goes to the panel instead of bouncing
                  through the storefront login. */
               let href = item.href
               if (item.action === CONTRACT_ACCOUNT) {
                  href = customerAuthenticated
                     ? ROUTE_PROFILE_PATH
                     : ROUTE_ADMIN_PATH
               }
               return (
                  <Link
                     key={item.id}
                     href={href}
                     className={cls}
                     aria-current={active ? CURRENT_PAGE_ARIA : undefined}
                  >
                     <ContentIcon name={item.icon} />
                     {item.label}
                  </Link>
               )
            })}
         </div>
      </nav>
   )
}
