'use client'

import { Button } from '@/components/admin/ui/button'
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   BanIcon,
   EyeIcon,
   MoreHorizontalIcon,
   SendIcon,
   ShieldCheckIcon,
   Trash2Icon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

const UNBAN_2 = 'unban' as const
const BAN_CONST_FORMAT_DETAIL_HREF_TA = 'ban' as const

const OWNER = 'owner' as const
const VIEW = 'view' as const
const EDIT = 'edit' as const
const RESEND = 'resend' as const
const ERASE = 'erase' as const
const BAN_ACTIONS_INCLUDES_BAN = 'ban' as const
const UNBAN = 'unban' as const
const ACTION_UNBAN = 'actionUnban' as const
const ACTION_BAN = 'actionBan' as const

/**
 * What can be done to one row.
 *
 * The rule the checklist asked for is "hide, do not disable": an action an
 * operator cannot take is not shown at all. A greyed-out button invites a click
 * and then explains nothing; a missing one leaves the menu short and honest.
 * That means `actions` is computed on the server, where the role is known, and
 * this component renders only what it is given — it never decides for itself
 * whether something is allowed.
 *
 * The consequence is that two administrators looking at the same list see
 * different menus, and that is correct: the menu describes what *this* reader
 * may do, not what exists.
 */
export type UserRowAction =
   'view' | 'edit' | 'ban' | 'unban' | 'resend' | 'erase'

export function UserRowMenu({
   id,
   type,
   isBanned,
   actions,
}: Readonly<{
   id: string
   type: 'owner' | 'customer'
   isBanned: boolean
   actions: UserRowAction[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   if (actions.length === 0) return null

   const formatAdminUsersOwnersEncodeUricomponentId = () => {
      const formatted = `/admin/users/owners/${encodeURIComponent(id)}` as const
      return formatted
   }
   const formatAdminUsersEncodeUricomponentId = () => {
      const formatted = `/admin/users/${encodeURIComponent(id)}` as const
      return formatted
   }
   const detailHref =
      type === OWNER
         ? formatAdminUsersOwnersEncodeUricomponentId()
         : formatAdminUsersEncodeUricomponentId()

   const formatDetailHrefTabAccess = () => {
      const formatted = `${detailHref}?tab=access` as const
      return formatted
   }
   const formatDetailHrefTabSecurity = () => {
      const formatted = `${detailHref}?tab=security` as const
      return formatted
   }
   const formatDetailHrefTabAccessIntentErase = () => {
      const formatted = `${detailHref}?tab=access&intent=erase` as const
      return formatted
   }
   const formatDetailHrefTabAccessIntentIsBannedUnbanBa = () => {
      const formatted =
         `${detailHref}?tab=access&intent=${isBanned ? UNBAN_2 : BAN_CONST_FORMAT_DETAIL_HREF_TA}` as const
      return formatted
   }
   return (
      <DropdownMenu>
         <DropdownMenuTrigger asChild>
            <Button
               variant="ghost"
               size="sm"
               className="size-8 p-0"
               aria-label={t('rowMenuLabel')}
            >
               <MoreHorizontalIcon className="size-4" />
            </Button>
         </DropdownMenuTrigger>
         <DropdownMenuContent align="end" className="w-48">
            {actions.includes(VIEW) ? (
               <DropdownMenuItem asChild>
                  <Link href={detailHref}>
                     <EyeIcon className="size-4" />
                     {t('actionView')}
                  </Link>
               </DropdownMenuItem>
            ) : null}
            {actions.includes(EDIT) ? (
               <DropdownMenuItem asChild>
                  <Link href={formatDetailHrefTabAccess()}>
                     <ShieldCheckIcon className="size-4" />
                     {t('actionEdit')}
                  </Link>
               </DropdownMenuItem>
            ) : null}
            {actions.includes(RESEND) ? (
               <DropdownMenuItem asChild>
                  <Link href={formatDetailHrefTabSecurity()}>
                     <SendIcon className="size-4" />
                     {t('actionResend')}
                  </Link>
               </DropdownMenuItem>
            ) : null}
            {actions.includes(ERASE) ? (
               <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                     <Link
                        href={formatDetailHrefTabAccessIntentErase()}
                        className="text-destructive"
                     >
                        <Trash2Icon className="size-4" />
                        {t('actionErase')}
                     </Link>
                  </DropdownMenuItem>
               </>
            ) : null}
            {actions.includes(BAN_ACTIONS_INCLUDES_BAN) ||
            actions.includes(UNBAN) ? (
               <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                     <Link
                        href={formatDetailHrefTabAccessIntentIsBannedUnbanBa()}
                        className={isBanned ? undefined : 'text-destructive'}
                     >
                        <BanIcon className="size-4" />
                        {t(isBanned ? ACTION_UNBAN : ACTION_BAN)}
                     </Link>
                  </DropdownMenuItem>
               </>
            ) : null}
         </DropdownMenuContent>
      </DropdownMenu>
   )
}
