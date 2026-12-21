import { FakeGatewayPanel } from '@/components/store/fake-gateway-panel'
import { resolvePaymentAdapter } from '@/lib/providers/payment'
import { formatter } from '@/lib/utils'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { notFound } from 'next/navigation'

const PERSIAN_LOCALE = 'fa' as const
const FAKE_GATEWAY = 'fakeGateway' as const
const FAKE = 'fake' as const
const LIMIT_10 = 10
const EMPTY_VALUE_MARKER = '—' as const

const t = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: FAKE_GATEWAY,
})

/**
 * The fake gateway's page.
 *
 * `notFound()` — not an error page — when the shop's active provider is not the
 * fake: on a live shop this route does not exist, and saying so is the honest
 * answer to someone who guessed the URL.
 */
interface FakeGatewayPageProps {
   readonly searchParams: Promise<{
      token?: string
      order?: string
      amount?: string
   }>
}

export default async function FakeGatewayPage({
   searchParams,
}: Readonly<FakeGatewayPageProps>) {
   const params = await searchParams
   const resolved = await resolvePaymentAdapter()

   if (!params.token || resolved?.adapter.code !== FAKE) notFound()

   const amountRial = Number(params.amount)
   /* Toman is what the customer reads and what the order stores; the gateway
      carries Rial. Formatting the Rial figure straight through would show a
      number ten times the order. */
   const amountLabel = Number.isFinite(amountRial)
      ? formatter.format(Math.round(amountRial / LIMIT_10))
      : t('amountUnknown')

   return (
      <main className="bg-background min-h-[60vh] py-10" dir="rtl">
         <h1 className="text-center text-2xl font-semibold">{t('title')}</h1>
         <FakeGatewayPanel
            token={params.token}
            orderNumber={params.order ?? EMPTY_VALUE_MARKER}
            amountLabel={amountLabel}
         />
      </main>
   )
}
