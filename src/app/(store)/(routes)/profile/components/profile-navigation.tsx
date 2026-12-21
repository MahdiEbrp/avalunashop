'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { CURRENT_PAGE_ARIA_VALUE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const PROFILE_PATH_SEPARATOR = '/'

export function ProfileNavigation() {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const pathname = usePathname()
   const links = [
      { href: '/profile/edit', label: t('switcherEdit') },
      { href: '/profile/orders', label: t('switcherOrders') },
      { href: '/profile/addresses', label: t('switcherAddresses') },
      { href: '/profile/tickets', label: t('switcherTickets') },
   ]
   return (
      <nav
         aria-label={t('accountNavigation')}
         className="hidden self-start rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-20 lg:block"
      >
         <h2 className="mb-3 px-3 text-sm font-bold">{t('accountTitle')}</h2>
         <ul className="space-y-1">
            {links.map(({ href, label }) => {
               const active =
                  pathname === href ||
                  pathname.startsWith(`${href}${PROFILE_PATH_SEPARATOR}`)
               return (
                  <li key={href}>
                     <Link
                        href={href}
                        aria-current={
                           active ? CURRENT_PAGE_ARIA_VALUE : undefined
                        }
                        className={cn(
                           'block rounded-xl px-3 py-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                           active
                              ? 'bg-secondary font-bold text-foreground'
                              : 'text-muted-foreground hover:bg-secondary'
                        )}
                     >
                        {label}
                     </Link>
                  </li>
               )
            })}
         </ul>
      </nav>
   )
}
