import type { SalesInvoice } from '@/lib/invoice'
import { persianAmountWordsToman } from '@/lib/persian-amount-words'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { ReceiptTextIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'

const t = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: MESSAGE_NAMESPACE.invoice,
})

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
const money = (value: number) => nf.format(Math.round(value))

/** Jalali issue date in Tehran time, whatever zone the server runs in. */
const jalaliDate = (value: Date) =>
   new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
   }).format(value)

function PartyField({
   label,
   value,
   ltr = false,
}: Readonly<{ label: string; value: string; ltr?: boolean }>) {
   return (
      <div className="flex min-w-0 items-baseline gap-2">
         <dt className="shrink-0 font-semibold text-muted-foreground">
            {label}:
         </dt>
         <dd
            dir={ltr ? 'ltr' : undefined}
            className={cn(
               'min-w-0 break-words font-medium',
               ltr && 'tabular-nums'
            )}
         >
            {value || t('emptyValue')}
         </dd>
      </div>
   )
}

function TotalRow({
   label,
   value,
   strong = false,
}: Readonly<{ label: string; value: string; strong?: boolean }>) {
   return (
      <div
         className={cn(
            'flex items-center justify-between gap-3 py-1.5',
            strong &&
               'mt-1 border-t-2 border-foreground/70 pt-2.5 text-base font-extrabold'
         )}
      >
         <span className={strong ? undefined : 'text-muted-foreground'}>
            {label}
         </span>
         <span className="tabular-nums font-semibold">{value}</span>
      </div>
   )
}

/**
 * The printed document itself: سربرگ فاکتور فروش، مشخصات فروشنده و خریدار،
 * جدول اقلام با تخفیف و مالیات بر ارزش افزوده، جمع‌ها، مبلغ به حروف و
 * جای مهر و امضا — the layout of the Iranian tax invoice, on one A4 sheet.
 *
 * `invoice-sheet` (globals.css) pins the light token palette inside the
 * sheet and, under `@media print`, hides the whole app shell around it, so
 * the same markup is the screen preview and the PDF.
 */
export function SalesInvoiceSheet({
   invoice,
}: Readonly<{ invoice: SalesInvoice }>) {
   const { seller, buyer } = invoice
   const taxLabel =
      invoice.taxPercent === null
         ? t('taxTotal')
         : t('taxTotalPercent', { percent: nf.format(invoice.taxPercent) })
   const shippingLabel = invoice.shippingMethodName
      ? t('shippingWithMethod', { method: invoice.shippingMethodName })
      : t('shipping')

   return (
      <article
         dir="rtl"
         className="invoice-sheet mx-auto w-full max-w-3xl rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-8"
      >
         {/* سربرگ */}
         <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-foreground/70 pb-4">
            <div className="min-w-0">
               <p className="flex items-center gap-1.5 text-xs font-semibold text-digikala">
                  <ReceiptTextIcon className="size-4" aria-hidden />
                  {seller.name || t('emptyValue')}
               </p>
               <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {t('title')}
               </h1>
               <p className="mt-1 text-sm text-muted-foreground">
                  {t('subtitle')}
               </p>
            </div>
            <dl className="grid gap-1.5 rounded-xl bg-muted px-4 py-3 text-sm">
               <PartyField
                  label={t('serialNumber')}
                  value={nf.format(invoice.number)}
               />
               <PartyField
                  label={t('issueDate')}
                  value={jalaliDate(invoice.createdAt)}
               />
            </dl>
         </header>

         {/* فروشنده / خریدار */}
         <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <section className="min-w-0 rounded-xl border border-border p-4">
               <h2 className="font-extrabold">{t('sellerTitle')}</h2>
               <dl className="mt-2.5 grid gap-1.5 text-sm">
                  <PartyField label={t('name')} value={seller.name} />
                  <PartyField
                     label={t('economicCode')}
                     value={seller.economicCode}
                     ltr
                  />
                  <PartyField
                     label={t('nationalId')}
                     value={seller.nationalId}
                     ltr
                  />
                  <PartyField
                     label={t('registrationNumber')}
                     value={seller.registrationNumber}
                     ltr
                  />
                  <PartyField label={t('address')} value={seller.address} />
                  <PartyField
                     label={t('postalCode')}
                     value={seller.postalCode}
                     ltr
                  />
                  <PartyField label={t('phone')} value={seller.phone} ltr />
               </dl>
            </section>
            <section className="min-w-0 rounded-xl border border-border p-4">
               <h2 className="font-extrabold">{t('buyerTitle')}</h2>
               <dl className="mt-2.5 grid gap-1.5 text-sm">
                  <PartyField label={t('name')} value={buyer.name} />
                  <PartyField
                     label={t('economicCode')}
                     value={buyer.economicCode ?? ''}
                     ltr
                  />
                  <PartyField
                     label={t('buyerNationalCode')}
                     value={buyer.nationalId ?? ''}
                     ltr
                  />
                  <PartyField label={t('address')} value={buyer.address} />
                  <PartyField
                     label={t('postalCode')}
                     value={buyer.postalCode}
                     ltr
                  />
                  <PartyField label={t('phone')} value={buyer.phone} ltr />
               </dl>
            </section>
         </div>

         {/* جدول اقلام */}
         <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-full border-collapse text-xs sm:text-sm">
               <thead>
                  <tr className="bg-muted text-start">
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colRow')}
                     </th>
                     <th className="border border-border px-2 py-2 text-start font-bold">
                        {t('colDescription')}
                     </th>
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colCount')}
                     </th>
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colUnit')}
                     </th>
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colUnitPrice')}
                     </th>
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colGross')}
                     </th>
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colDiscount')}
                     </th>
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colTax')}
                     </th>
                     <th className="border border-border px-2 py-2 font-bold">
                        {t('colTotal')}
                     </th>
                  </tr>
               </thead>
               <tbody>
                  {invoice.lines.map((line, index) => (
                     <tr key={`${line.title}-${index}`}>
                        <td className="border border-border px-2 py-2 text-center tabular-nums">
                           {nf.format(index + 1)}
                        </td>
                        <td className="border border-border px-2 py-2 font-medium break-words">
                           {line.title}
                           {line.variantTitle ? (
                              <span className="block text-xs text-muted-foreground">
                                 {line.variantTitle}
                              </span>
                           ) : null}
                        </td>
                        <td className="border border-border px-2 py-2 text-center tabular-nums">
                           {nf.format(line.count)}
                        </td>
                        <td className="border border-border px-2 py-2 text-center">
                           {t('unitItem')}
                        </td>
                        <td className="border border-border px-2 py-2 text-center tabular-nums">
                           {money(line.unitPrice)}
                        </td>
                        <td className="border border-border px-2 py-2 text-center tabular-nums">
                           {money(line.gross)}
                        </td>
                        <td className="border border-border px-2 py-2 text-center tabular-nums">
                           {line.discount > 0
                              ? money(line.discount)
                              : t('emptyValue')}
                        </td>
                        <td className="border border-border px-2 py-2 text-center tabular-nums">
                           {line.tax > 0 ? money(line.tax) : t('emptyValue')}
                        </td>
                        <td className="border border-border px-2 py-2 text-center font-bold tabular-nums">
                           {money(line.total)}
                        </td>
                     </tr>
                  ))}
               </tbody>
               <tfoot>
                  <tr className="bg-muted font-bold">
                     <td
                        colSpan={5}
                        className="border border-border px-2 py-2 text-start"
                     >
                        {t('itemsTotal')}
                     </td>
                     <td className="border border-border px-2 py-2 text-center tabular-nums">
                        {money(invoice.itemsTotal)}
                     </td>
                     <td className="border border-border px-2 py-2 text-center tabular-nums">
                        {invoice.discountTotal > 0
                           ? money(invoice.discountTotal)
                           : t('emptyValue')}
                     </td>
                     <td className="border border-border px-2 py-2 text-center tabular-nums">
                        {invoice.taxTotal > 0
                           ? money(invoice.taxTotal)
                           : t('emptyValue')}
                     </td>
                     <td className="border border-border px-2 py-2 text-center tabular-nums">
                        {money(invoice.taxableTotal + invoice.taxTotal)}
                     </td>
                  </tr>
               </tfoot>
            </table>
         </div>

         {/* جمع‌ها */}
         <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 rounded-xl bg-muted p-4 text-sm leading-7">
               <p>
                  <span className="font-semibold text-muted-foreground">
                     {t('amountInWords')}:{' '}
                  </span>
                  <span className="font-bold">
                     {persianAmountWordsToman(invoice.payable)}
                  </span>
               </p>
               <p className="mt-1.5 font-semibold">
                  {invoice.isPaid ? t('paidNote') : t('unpaidNote')}
               </p>
               {invoice.cashOnDelivery && !invoice.isPaid ? (
                  <p className="mt-1.5">{t('cashOnDeliveryNote')}</p>
               ) : null}
               {invoice.shippingOnDelivery ? (
                  <p className="mt-1.5">{t('shippingOnDelivery')}</p>
               ) : null}
            </div>
            <div className="min-w-0 text-sm">
               <TotalRow
                  label={t('itemsTotal')}
                  value={`${money(invoice.itemsTotal)} ${t('tomanUnit')}`}
               />
               {invoice.discountTotal > 0 ? (
                  <TotalRow
                     label={t('discountTotal')}
                     value={`− ${money(invoice.discountTotal)} ${t('tomanUnit')}`}
                  />
               ) : null}
               <TotalRow
                  label={t('taxableTotal')}
                  value={`${money(invoice.taxableTotal)} ${t('tomanUnit')}`}
               />
               <TotalRow
                  label={taxLabel}
                  value={`${money(invoice.taxTotal)} ${t('tomanUnit')}`}
               />
               <TotalRow
                  label={shippingLabel}
                  value={
                     invoice.shippingOnDelivery
                        ? t('emptyValue')
                        : `${money(invoice.shipping)} ${t('tomanUnit')}`
                  }
               />
               <TotalRow
                  label={t('payable')}
                  value={`${money(invoice.payable)} ${t('tomanUnit')}`}
                  strong
               />
            </div>
         </div>

         {/* مهر و امضا */}
         <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="flex h-28 flex-col rounded-xl border border-dashed border-border p-3">
               <span className="text-sm font-bold">{t('sellerSignature')}</span>
            </div>
            <div className="flex h-28 flex-col rounded-xl border border-dashed border-border p-3">
               <span className="text-sm font-bold">{t('buyerSignature')}</span>
            </div>
         </div>
      </article>
   )
}
