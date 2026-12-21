'use client'

import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { Button } from '@/components/admin/ui/button'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'react-hot-toast'

const API_ADMIN_USERS_BULK_PATH = '/api/admin/users/bulk' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const CONTRACT_BAN = 'ban' as const
const CONTRACT_UNBAN = 'unban' as const
const CONTRACT_VERIFY = 'verify' as const
const CONTRACT_OUTLINE = 'outline' as const
const CONTRACT_SECONDARY = 'secondary' as const

/**
 * The bar that appears once rows are selected.
 *
 * It floats over the bottom of the viewport rather than sitting above the table,
 * because on a phone the table is three screens tall and a bar at the top is
 * gone by the time you have picked the rows you meant to pick. It is also
 * *fixed*, so it stays reachable while the list scrolls under it.
 *
 * The three actions are the ones the route supports. There is no delete here on
 * purpose: a bulk ban is reversible and a bulk delete is not, and the operator
 * who wants to delete one account can open it.
 *
 * Selection lives in the table, which owns the checkboxes; this component only
 * receives what is selected and calls back when the work is done, so a refresh
 * clears the checkboxes together with the stale rows.
 */
export interface BulkBarProps {
   selectedIds: string[]
   onClear: () => void
}

const ACTION_KEYS = {
   ban: 'bulkBan',
   unban: 'bulkUnban',
   verify: 'bulkVerify',
} as const

type BulkAction = keyof typeof ACTION_KEYS

export function BulkBar({ selectedIds, onClear }: Readonly<BulkBarProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const router = useRouter()
   const [pending, setPending] = React.useState<BulkAction | null>(null)
   const [confirmBan, setConfirmBan] = React.useState(false)

   if (selectedIds.length === 0) return null

   const run = async (action: BulkAction) => {
      setPending(action)
      try {
         const response = await fetch(API_ADMIN_USERS_BULK_PATH, {
            method: HTTP_POST_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ ids: selectedIds, action }),
         })

         if (!response.ok) {
            toast.error(t('bulkFailed'))
            return
         }

         const result = (await response.json()) as {
            changed: number
            skipped: number
         }
         /* The counts are the report: «۴۰ تغییریافت، ۳ از قبل همین بود» is a
            different fact from «۴۳ انجام شد» and the operator needs the first.*/
         toast.success(
            t('bulkDone', {
               changed: new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                  result.changed
               ),
               skipped: new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                  result.skipped
               ),
            })
         )
         onClear()
         router.refresh()
      } catch {
         toast.error(t('bulkFailed'))
      } finally {
         setPending(null)
      }
   }

   return (
      <div
         role="region"
         aria-label={t('bulkBarLabel')}
         className="fixed inset-x-3 bottom-3 z-40 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-lg md:inset-x-auto md:left-1/2 md:w-fit md:-translate-x-1/2"
      >
         <span className="text-sm font-medium">
            {t('bulkSelected', {
               count: new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                  selectedIds.length
               ),
            })}
         </span>
         {([CONTRACT_BAN, CONTRACT_UNBAN, CONTRACT_VERIFY] as const).map(
            (action) => (
               <Button
                  key={action}
                  type="button"
                  size="sm"
                  variant={
                     action === CONTRACT_BAN
                        ? CONTRACT_OUTLINE
                        : CONTRACT_SECONDARY
                  }
                  disabled={pending !== null}
                  onClick={() => {
                     if (action === CONTRACT_BAN) setConfirmBan(true)
                     else void run(action)
                  }}
               >
                  {t(ACTION_KEYS[action])}
               </Button>
            )
         )}
         <Button type="button" size="sm" variant="ghost" onClick={onClear}>
            {t('bulkClear')}
         </Button>
         <ConfirmDialog
            open={confirmBan}
            onOpenChange={setConfirmBan}
            title={t('bulkBan')}
            description={t('bulkBanConfirm', {
               count: new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                  selectedIds.length
               ),
            })}
            confirmLabel={t('bulkBan')}
            onConfirm={() => {
               setConfirmBan(false)
               void run(CONTRACT_BAN)
            }}
         />
      </div>
   )
}
