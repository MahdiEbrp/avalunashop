'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { Button } from '@/components/ui/button'
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useSyncedState } from '@/hooks/use-synced-state'
import { ChevronsUpDownIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import React from 'react'

export function UserCombobox({
   initialValue,
}: Readonly<{ initialValue: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const [value] = useSyncedState<string>(initialValue)

   const categories = [
      {
         title: t('switcherAddresses'),
         description: t('switcherAddressesDesc'),
         value: '/profile/addresses',
      },
      {
         title: t('switcherEdit'),
         description: t('switcherEditDesc'),
         value: '/profile/edit',
      },
      {
         title: t('switcherOrders'),
         description: t('switcherOrdersDesc'),
         value: '/profile/orders',
      },
      {
         title: t('switcherTickets'),
         description: t('switcherTicketsDesc'),
         value: '/profile/tickets',
      },
   ]

   function getCategoryTitle() {
      for (const category of categories) {
         if (value === category.value || value.startsWith(`${category.value}/`))
            return category.title
      }
      return t('accountTitle')
   }

   return (
      <DropdownMenu>
         <DropdownMenuTrigger asChild>
            <Button
               variant="outline"
               className="flex max-w-full gap-2 lg:hidden"
            >
               <span className="truncate">{getCategoryTitle()}</span>
               <ChevronsUpDownIcon className="h-4" aria-hidden="true" />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent>
            {categories.map(({ title, value: href }) => (
               <DropdownMenuItem asChild key={title}>
                  <Link
                     href={href}
                     aria-current={
                        value === href || value.startsWith(`${href}/`)
                           ? 'page'
                           : undefined
                     }
                  >
                     {title}
                  </Link>
               </DropdownMenuItem>
            ))}
         </DropdownMenuContent>
      </DropdownMenu>
   )
}
