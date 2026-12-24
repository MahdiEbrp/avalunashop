'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { format } from 'date-fns-jalali'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const REFUND_COMPLETED = 'RefundCompleted' as const
const PP_DATE_FORMAT_NEW_DATE_RE = 'PP' as const
const DENIED = 'Denied' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_CONFLICT_STATUS = 409
const LIMIT_5 = 5

/** Orders in these states are past the point of no return for a refund request. */
const REFUNDABLE_STATUSES = new Set(['Processing', 'Shipped', 'Delivered'])
const REFUND_CLOSED_STATUSES = new Set([
   'RefundProcessing',
   'RefundCompleted',
   'Denied',
])

export interface CustomerRefundView {
   id: string
   amount: number
   createdAt: string
}

interface RefundSectionProps {
   order: {
      id: string
      status: string
      isPaid: boolean
      payable: number
      refund: CustomerRefundView | null
   }
   onChanged: () => void
}

const money = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * Customer-facing refund request and status.
 *
 * The API (`POST /api/orders/[orderId]/refund`) has existed all along, but
 * nothing in the storefront called it: a customer who wanted their money back
 * had to write to support. This panel is the missing half.
 *
 * It is deliberately explicit about what happens next. Refunds are completed
 * **manually, outside the payment gateway** (the admin records the transfer),
 * so the copy never claims the money has been returned automatically.
 */
export function RefundSection({
   order,
   onChanged,
}: Readonly<RefundSectionProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.refund)
   const [reason, setReason] = useState('')
   const [submitting, setSubmitting] = useState(false)
   const [error, setError] = useState('')

   const refundable =
      order.isPaid && REFUNDABLE_STATUSES.has(order.status) && !order.refund
   const closed =
      Boolean(order.refund) || REFUND_CLOSED_STATUSES.has(order.status)

   function statusMessage() {
      const { refund } = order
      /* The panel only renders this for a closed order, so a missing request
         means the denial was recorded on the order itself — and then there is no
         date to quote, which is why this uses its own copy. */
      if (!refund) return t('statusDeniedNoRequest')

      if (order.status === REFUND_COMPLETED) {
         return t('statusCompleted', {
            amount: money.format(refund.amount),
            date: format(
               new Date(refund.createdAt),
               PP_DATE_FORMAT_NEW_DATE_RE
            ),
         })
      }
      if (order.status === DENIED) {
         return t('statusDenied', {
            date: format(
               new Date(refund.createdAt),
               PP_DATE_FORMAT_NEW_DATE_RE
            ),
         })
      }

      return t('statusPending', {
         amount: money.format(refund.amount),
         date: format(new Date(refund.createdAt), PP_DATE_FORMAT_NEW_DATE_RE),
      })
   }

   async function submitRefund() {
      setSubmitting(true)
      setError('')

      try {
         const formatApiOrdersEncodeUricomponentOrderIdRefund = () => {
            const formatted =
               `/api/orders/${encodeURIComponent(order.id)}/refund` as const
            return formatted
         }
         const response = await fetch(
            formatApiOrdersEncodeUricomponentOrderIdRefund(),
            {
               method: HTTP_POST_METHOD,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
               body: JSON.stringify({ reason: reason.trim() }),
            }
         )

         if (response.status === HTTP_CONFLICT_STATUS) {
            setError(t('errAlreadyRequested'))
            return
         }
         if (!response.ok) {
            setError(t('errRequestFailed'))
            return
         }

         setReason('')
         toast.success(t('requestSubmitted'))
         onChanged()
      } catch {
         setError(t('errRequestFailed'))
      } finally {
         setSubmitting(false)
      }
   }

   if (!order.isPaid) return null

   return (
      <Card>
         <CardHeader>
            <h2 className="font-bold">{t('heading')}</h2>
            <p className="text-xs leading-6 text-muted-foreground">
               {t('manualNotice')}
            </p>
         </CardHeader>
         <CardContent className="space-y-3">
            {closed ? (
               <p className="rounded-lg border border-border bg-muted/40 p-3 leading-7">
                  {statusMessage()}
               </p>
            ) : null}

            {refundable ? (
               <div className="space-y-3">
                  <div className="space-y-1">
                     <Label htmlFor="refund-reason">{t('reasonLabel')}</Label>
                     <Textarea
                        id="refund-reason"
                        value={reason}
                        maxLength={500}
                        rows={3}
                        disabled={submitting}
                        placeholder={t('reasonPlaceholder')}
                        onChange={(event) => {
                           setReason(event.target.value)
                        }}
                     />
                     <p className="text-xs text-muted-foreground">
                        {t('amountHint', {
                           amount: money.format(order.payable),
                        })}
                     </p>
                  </div>
                  <div className="space-y-1">
                     <Label htmlFor="refund-amount-readonly">
                        {t('amountLabel')}
                     </Label>
                     <Input
                        id="refund-amount-readonly"
                        readOnly
                        dir="ltr"
                        value={order.payable}
                     />
                  </div>
                  {error ? (
                     <p role="alert" className="text-destructive">
                        {error}
                     </p>
                  ) : null}
                  <Button
                     disabled={submitting || reason.trim().length < LIMIT_5}
                     onClick={() => {
                        void submitRefund()
                     }}
                  >
                     {submitting ? t('submitting') : t('submit')}
                  </Button>
               </div>
            ) : null}

            {!refundable && !closed ? (
               <p className="text-muted-foreground">{t('notEligible')}</p>
            ) : null}
         </CardContent>
      </Card>
   )
}
