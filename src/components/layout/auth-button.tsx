'use client'

import { Button } from '@/components/ui/button'
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import config from '@/config/site'
import { useSessionIdentity } from '@/hooks/use-session-identity'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import {
   ChevronDownIcon,
   CircleUserRoundIcon,
   HeartIcon,
   KeyRoundIcon,
   LayoutDashboardIcon,
   ListOrderedIcon,
   LogOutIcon,
   MapPinIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

import { GuestAuthButton } from './auth-drawer'

const API_AUTH_LOGOUT_PATH = '/api/auth/logout' as const
const API_ADMIN_AUTH_LOGOUT_PATH = '/api/admin/auth/logout' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const EMPTY_JSON_BODY = '{}' as const
const HTTP_STATUS_200 = 200
const ADMIN_USERS_NAMESPACE = 'adminUsers' as const
const ADMIN_PATH = '/admin'
const CUSTOMER_SEPARATOR = ' · '
const ROLE_MESSAGE_PREFIX = 'role_' as const

/* Highest first, mirroring ROLE_RANK in lib/permissions. */
const ROLE_ORDER = [
   'owner',
   'admin',
   'seller',
   'sales',
   'catalog',
   'warehouse',
   'support',
] as const

async function logOut(endpoint: string) {
   try {
      const response = await fetch(endpoint, {
         method: HTTP_POST_METHOD,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
         body: EMPTY_JSON_BODY,
         cache: FETCH_CACHE_NO_STORE,
      })
      if (response.status === HTTP_STATUS_200) globalThis.location.reload()
   } catch (error) {
      console.error({ error })
   }
}

/**
 * Login button for guests; for anyone signed in — customer, seller or
 * staff — an account popover for the identity they actually hold.
 *
 * The two session namespaces stay separate (see lib/auth-identity), so the
 * menu is assembled per door: panel links only with an admin session,
 * orders/wishlist/addresses only with a customer session, and each logout
 * ends only its own namespace. An operator browsing the shop therefore
 * sees their name and «پنل مدیریت», never «ورود / ثبت‌نام».
 */
export function AuthButton() {
   const t = useTranslations(MESSAGE_NAMESPACE.authButton)
   const rolesT = useTranslations(ADMIN_USERS_NAMESPACE)
   const { identity, customerMarker, adminMarker, anyMarker } =
      useSessionIdentity()

   if (!anyMarker) return <GuestAuthButton />
   /* The server verified both markers are stale: fall back to guest. While
      identity is still loading (or the read failed) the marker wins, so a
      signed-in operator never flashes the login entry. */
   if (identity && !identity.customer && !identity.admin) {
      return <GuestAuthButton />
   }

   const customer = identity?.customer ?? null
   const admin = identity?.admin ?? null
   const hasCustomer = customerMarker && (!identity || customer !== null)
   const hasAdmin = adminMarker && (!identity || admin !== null)
   const primary = admin ?? customer
   const displayName = primary?.name ?? primary?.email ?? t('account')
   const initial = displayName.trim().charAt(0)
   const topRole = admin
      ? ROLE_ORDER.find((role) => admin.roles.includes(role))
      : undefined
   let subtitle = config.name
   if (topRole) subtitle = rolesT(`${ROLE_MESSAGE_PREFIX}${topRole}`)
   else if (hasCustomer) subtitle = t('customerAccount')
   const bothSessions = hasCustomer && hasAdmin

   return (
      <DropdownMenu dir="rtl">
         <DropdownMenuTrigger asChild>
            <Button
               variant="outline"
               className="h-10 gap-1.5 px-3 md:px-4"
               aria-label={t('account')}
            >
               {primary ? (
                  <span
                     className="bg-secondary text-secondary-foreground grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold"
                     aria-hidden="true"
                  >
                     {initial}
                  </span>
               ) : (
                  <CircleUserRoundIcon className="h-5 w-5" aria-hidden="true" />
               )}
               <span className="hidden max-w-28 truncate text-xs font-medium sm:inline">
                  {displayName}
               </span>
               <ChevronDownIcon
                  className="hidden h-4 w-4 text-muted-foreground sm:inline"
                  aria-hidden="true"
               />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent className="w-64" align="end" sideOffset={8}>
            <DropdownMenuLabel>
               <span className="block truncate">{displayName}</span>
               <span className="text-muted-foreground block truncate text-xs font-normal">
                  {subtitle}
                  {bothSessions &&
                  customer &&
                  admin &&
                  customer.id !== admin.id &&
                  customer.name
                     ? `${CUSTOMER_SEPARATOR}${customer.name}`
                     : ''}
               </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
               {hasAdmin && (
                  <>
                     <Link href={ADMIN_PATH}>
                        <DropdownMenuItem className="flex cursor-pointer gap-2">
                           <LayoutDashboardIcon
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                           />
                           {t('adminPanel')}
                        </DropdownMenuItem>
                     </Link>
                     <Link href="/admin/account">
                        <DropdownMenuItem className="flex cursor-pointer gap-2">
                           <KeyRoundIcon
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                           />
                           {t('adminAccount')}
                        </DropdownMenuItem>
                     </Link>
                  </>
               )}
               {hasCustomer && (
                  <>
                     <Link href="/profile">
                        <DropdownMenuItem className="flex cursor-pointer gap-2">
                           <CircleUserRoundIcon
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                           />
                           {t('profile')}
                        </DropdownMenuItem>
                     </Link>
                     <Link href="/profile/orders">
                        <DropdownMenuItem className="flex cursor-pointer gap-2">
                           <ListOrderedIcon
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                           />
                           {t('orders')}
                        </DropdownMenuItem>
                     </Link>
                     <Link href="/wishlist">
                        <DropdownMenuItem className="flex cursor-pointer gap-2">
                           <HeartIcon
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                           />
                           {t('favorites')}
                        </DropdownMenuItem>
                     </Link>
                     <Link href="/profile/addresses">
                        <DropdownMenuItem className="flex cursor-pointer gap-2">
                           <MapPinIcon
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                           />
                           {t('addresses')}
                        </DropdownMenuItem>
                     </Link>
                  </>
               )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {hasCustomer && (
               <DropdownMenuItem
                  variant="danger"
                  className="flex cursor-pointer gap-2"
                  onSelect={() => {
                     void logOut(API_AUTH_LOGOUT_PATH)
                  }}
               >
                  <LogOutIcon className="h-4 w-4" aria-hidden="true" />
                  {bothSessions ? t('logoutStorefront') : t('logout')}
               </DropdownMenuItem>
            )}
            {hasAdmin && (
               <DropdownMenuItem
                  variant="danger"
                  className="flex cursor-pointer gap-2"
                  onSelect={() => {
                     void logOut(API_ADMIN_AUTH_LOGOUT_PATH)
                  }}
               >
                  <LogOutIcon className="h-4 w-4" aria-hidden="true" />
                  {bothSessions ? t('logoutAdmin') : t('logout')}
               </DropdownMenuItem>
            )}
         </DropdownMenuContent>
      </DropdownMenu>
   )
}
