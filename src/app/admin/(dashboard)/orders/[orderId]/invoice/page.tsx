import { InvoicePrintButton } from '@/components/invoice/print-button'
import { SalesInvoiceSheet } from '@/components/invoice/sales-invoice'
import { loadAdminInvoice } from '@/lib/invoice-order'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ArrowRightIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

const CONTRACT_ORDERS = 'orders' as const

/**
 * «فاکتور فروش» for one order, printable on A4 (PDF through the browser
 * print dialog). Reading an invoice is reading the order, so the gate is
 * the same `orders:read` as the detail page — checked here, before the
 * query, not only in the section layout.
 */
export default async function AdminOrderInvoicePage({
   params,
}: Readonly<{ params: Promise<{ orderId: string }> }>) {
   await requireAdminPagePermission(CONTRACT_ORDERS)
   const { orderId } = await params
   const [invoice, t] = await Promise.all([
      loadAdminInvoice(orderId),
      getTranslations(MESSAGE_NAMESPACE.invoice),
   ])
   if (!invoice) notFound()

   return (
      <div className="min-w-0 space-y-4 pb-12">
         <div className="flex flex-wrap items-center gap-3 print:hidden">
            <Link
               href={`/admin/orders/${orderId}`}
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
