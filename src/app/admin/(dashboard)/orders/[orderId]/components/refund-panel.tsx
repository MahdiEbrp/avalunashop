'use client'

import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { format } from 'date-fns-jalali'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const REFUND_PROCESSING = 'RefundProcessing' as const
const TRIPLE_COUNT = 3
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const COMPLETE = 'complete' as const
const HTTP_CONFLICT_STATUS = 409
const PP_DD_FORMAT_NEW_DATE_REF = 'PP' as const
const DENY = 'deny' as const
const REFUND_COMPLETED = 'RefundCompleted' as const

export interface AdminRefundView {
   id: string
   amount: number
   reason: string
   createdAt: string
   updatedAt: string
}

interface RefundPanelProps {
   orderId: string
   orderStatus: string
   refund: AdminRefundView | null
}

const money = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * Admin side of the refund workflow.
 *
 * `PATCH /api/admin/orders/[orderId]/refund` has been able to approve or deny a
 * request since the API was written, but there was no way to call it from the
 * dashboard. The approval is a **manual** one: the operator transfers the money
 * outside the gateway and then confirms here, so the confirm step states that
 * explicitly and records the operator's note in the refund audit trail.
 */
export function RefundPanel({
   orderId,
   orderStatus,
   refund,
}: Readonly<RefundPanelProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminOrders)
   const router = useRouter()
   const [note, setNote] = useState('')
   const [loading, setLoading] = useState(false)
   const [error, setError] = useState('')

   if (!refund) return null

   const pending = orderStatus === REFUND_PROCESSING
   const noteTooShort = note.trim().length < TRIPLE_COUNT

   async function decide(action: 'complete' | 'deny') {
      setLoading(true)
      setError('')

      try {
         const formatApiAdminOrdersEncodeUricomponentOrderIdRe = () => {
            const formatted =
               `/api/admin/orders/${encodeURIComponent(orderId)}/refund` as const
            return formatted
         }
         const response = await fetch(
            formatApiAdminOrdersEncodeUricomponentOrderIdRe(),
            {
               method: HTTP_PATCH_METHOD,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
               body: JSON.stringify({
                  action,
                  note: note.trim(),
                  ...(action === COMPLETE
                     ? { manualConfirmation: true as const }
                     : {}),
               }),
            }
         )

         if (!response.ok) {
            setError(
               response.status === HTTP_CONFLICT_STATUS
                  ? t('refundConflict')
                  : t('refundFailed')
            )
            return
         }

         toast.success(
            action === COMPLETE
               ? t('refundCompletedToast')
               : t('refundDeniedToast')
         )
         setNote('')
         router.refresh()
      } catch {
         setError(t('refundFailed'))
      } finally {
         setLoading(false)
      }
   }

   return (
      <section className="mt-4 space-y-3 rounded-lg border border-border p-4 text-sm">
         <h2 className="text-lg font-bold tracking-normal">
            {t('refundTitle')}
         </h2>

         <dl className="grid gap-2 sm:grid-cols-2">
            <div>
               <dt className="text-muted-foreground">{t('refundAmount')}</dt>
               <dd className="font-semibold">
                  {t('tomanAmount', {
                     amount: money.format(refund.amount),
                  })}
               </dd>
            </div>
            <div>
               <dt className="text-muted-foreground">
                  {t('refundRequestedAt')}
               </dt>
               <dd>
                  {format(
                     new Date(refund.createdAt),
                     PP_DD_FORMAT_NEW_DATE_REF
                  )}
               </dd>
            </div>
            <div className="sm:col-span-2">
               <dt className="text-muted-foreground">
                  {t('refundCustomerReason')}
               </dt>
               <dd className="whitespace-pre-line leading-7">
                  {refund.reason}
               </dd>
            </div>
         </dl>

         {pending ? (
            <div className="space-y-3 border-t pt-3">
               <p className="rounded-md bg-muted p-3 leading-7">
                  {t('refundManualConfirmationNotice')}
               </p>
               <div className="space-y-1">
                  <label
                     htmlFor="refund-decision-note"
                     className="text-sm font-medium"
                  >
                     {t('refundNoteLabel')}
                  </label>
                  <Input
                     id="refund-decision-note"
                     value={note}
                     maxLength={500}
                     disabled={loading}
                     placeholder={t('refundNotePlaceholder')}
                     onChange={(event) => {
                        setNote(event.target.value)
                     }}
                  />
               </div>
               {error ? (
                  <p role="alert" className="text-sm text-destructive">
                     {error}
                  </p>
               ) : null}
               <div className="flex flex-wrap gap-2">
                  <Button
                     disabled={loading || noteTooShort}
                     onClick={() => {
                        void decide(COMPLETE)
                     }}
                  >
                     {t('refundConfirmTransferred')}
                  </Button>
                  <Button
                     variant="destructive"
                     disabled={loading || noteTooShort}
                     onClick={() => {
                        void decide(DENY)
                     }}
                  >
                     {t('refundDeny')}
                  </Button>
               </div>
            </div>
         ) : (
            <p className="border-t pt-3 leading-7 text-muted-foreground">
               {orderStatus === REFUND_COMPLETED
                  ? t('refundStateCompleted')
                  : t('refundStateDenied')}
            </p>
         )}
      </section>
   )
}
