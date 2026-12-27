import { InvoicePrintButton } from '@/components/invoice/print-button'
import { SalesInvoiceSheet } from '@/components/invoice/sales-invoice'
import { loadCustomerInvoice } from '@/lib/invoice-order'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ArrowRightIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

const USER_ID_HEADER = 'x-user-id' as const

/**
 * The customer's own «فاکتور فروش», printable on A4 (PDF through the
 * browser print dialog). The proxy stamps the verified customer id; the
 * query is scoped to it, so another customer's order id is not found.
 */
export default async function CustomerOrderInvoicePage({
   params,
}: Readonly<{ params: Promise<{ orderId: string }> }>) {
   const { orderId } = await params
   const requestHeaders = await headers()
   const userId = requestHeaders.get(USER_ID_HEADER)
   if (!userId) notFound()

   const [invoice, t] = await Promise.all([
      loadCustomerInvoice(orderId, userId),
      getTranslations(MESSAGE_NAMESPACE.invoice),
   ])
   if (!invoice) notFound()

   return (
      <div dir="rtl" className="min-w-0 space-y-4 pb-12">
         <div className="flex flex-wrap items-center gap-3 print:hidden">
            <Link
               href={`/profile/orders/${orderId}`}
               className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
               <ArrowRightIcon className="size-4" aria-hidden />
               {t('backToOrder')}
            </Link>
            <div className="ms-auto flex flex-wrap items-center gap-3">
               <p className="text-xs text-muted-foreground">{t('printHint')}</p>
               <InvoicePrintButton />
            </div>
         </div>
         <SalesInvoiceSheet invoice={invoice} />
      </div>
   )
}
