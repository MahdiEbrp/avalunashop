/**
 * The fake gateway's payment page.
 *
 * Reachable only from `FakePaymentAdapter.create`, and only in a shop whose
 * provider row is `mode = Fake`. It is a real page because the flow it
 * demonstrates is real: the customer lands here exactly as they would on
 * TabaPay's, and pressing the button drives the same callback route the live
 * gateway returns to — which is what makes the settlement, the paid
 * notification and the revenue figure reachable end to end.
 *
 * The server component does the settling; this client component only renders the
 * two buttons and the explanation of what it is.
 */
'use client'

import { ButtonBase } from '@/components/ui/button-base'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { useState } from 'react'

const PERSIAN_LOCALE = 'fa' as const
const FAKE_GATEWAY = 'fakeGateway' as const
const SUCCESS = 'success' as const
const PAY_SET_BUSY_OUTCOME_SUC = 'pay' as const
const CANCEL = 'cancel' as const
const FAILED = 'failed' as const

const t = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: FAKE_GATEWAY,
})

interface FakeGatewayPanelProps {
   readonly token: string
   readonly orderNumber: string
   readonly amountLabel: string
}

export function FakeGatewayPanel({
   token,
   orderNumber,
   amountLabel,
}: Readonly<FakeGatewayPanelProps>) {
   const [busy, setBusy] = useState<'pay' | 'cancel' | null>(null)

   /* A plain navigation, not `fetch`: the callback answers with a 303 redirect to
      `/checkout?payment=…`, and the browser has to follow it so the customer ends
      up on the confirmation the real gateway also sends them to.
      `globalThis.location` rather than `window.location` — this file also has to
      parse under the SSR environment, where `window` is not defined. */
   const go = (outcome: 'success' | 'failed') => {
      setBusy(outcome === SUCCESS ? PAY_SET_BUSY_OUTCOME_SUC : CANCEL)

      const formatApiPaymentsFakeCallbackTokenEncodeUricompo = () => {
         const formatted =
            `/api/payments/fake/callback?token=${encodeURIComponent(token)}&outcome=${outcome}` as const
         return formatted
      }
      globalThis.location.assign(
         formatApiPaymentsFakeCallbackTokenEncodeUricompo()
      )
   }

   return (
      <div className="mx-auto w-full max-w-lg space-y-6 p-6">
         <div className="border-warning/40 bg-warning/10 text-warning-foreground rounded-lg border p-4 text-sm">
            {t('warning')}
         </div>

         <dl className="divide-border divide-y rounded-lg border">
            <div className="flex items-center justify-between p-4">
               <dt className="text-muted-foreground text-sm">
                  {t('orderNumber')}
               </dt>
               <dd className="font-mono">{orderNumber}</dd>
            </div>
            <div className="flex items-center justify-between p-4">
               <dt className="text-muted-foreground text-sm">{t('amount')}</dt>
               <dd className="font-semibold">{amountLabel}</dd>
            </div>
         </dl>

         <div className="flex flex-col gap-3 sm:flex-row-reverse">
            <ButtonBase
               type="button"
               onClick={() => {
                  go(SUCCESS)
               }}
               disabled={busy !== null}
               className="bg-primary text-primary-foreground flex-1 rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            >
               {busy === PAY_SET_BUSY_OUTCOME_SUC ? t('paying') : t('pay')}
            </ButtonBase>
            <ButtonBase
               type="button"
               onClick={() => {
                  go(FAILED)
               }}
               disabled={busy !== null}
               className="border-border hover:bg-secondary flex-1 rounded-md border px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            >
               {busy === CANCEL ? t('cancelling') : t('cancel')}
            </ButtonBase>
         </div>
      </div>
   )
}
