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
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import {
   ChevronDownIcon,
   CircleUserRoundIcon,
   HeartIcon,
   ListOrderedIcon,
   LogOutIcon,
   MapPinIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

import { GuestAuthButton } from './auth-drawer'

const API_AUTH_LOGOUT_PATH = '/api/auth/logout' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const EMPTY_JSON_BODY = '{}' as const
const HTTP_STATUS_200 = 200

async function logOut() {
   try {
      const response = await fetch(API_AUTH_LOGOUT_PATH, {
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
 * Login button for guests; for members, an account popover with the real
 * destinations of this shop (orders / wishlist / addresses / logout).
 */
export function AuthButton() {
   const t = useTranslations(MESSAGE_NAMESPACE.authButton)
   const { authenticated } = useAuthenticated()

   if (!authenticated) return <GuestAuthButton />

   return (
      <DropdownMenu dir="rtl">
         <DropdownMenuTrigger asChild>
            <Button
               variant="outline"
               className="h-10 gap-1.5 px-3 md:px-4"
               aria-label={t('account')}
            >
               <CircleUserRoundIcon className="h-5 w-5" aria-hidden="true" />
               <span className="hidden text-xs font-medium sm:inline">
                  {t('account')}
               </span>
               <ChevronDownIcon
                  className="hidden h-4 w-4 text-muted-foreground sm:inline"
                  aria-hidden="true"
               />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent className="w-60" align="end" sideOffset={8}>
            <DropdownMenuLabel variant="muted">{config.name}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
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
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
               variant="danger"
               className="flex cursor-pointer gap-2"
               onSelect={() => {
                  void logOut()
               }}
            >
               <LogOutIcon className="h-4 w-4" aria-hidden="true" />
               {t('logout')}
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   )
}
