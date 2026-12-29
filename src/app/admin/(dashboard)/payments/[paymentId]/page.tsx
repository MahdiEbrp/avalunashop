import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Separator } from '@/components/admin/ui/separator'
import {
   StatusBadge,
   paymentStatusTone,
} from '@/components/admin/ui/status-badge'
import { formatJalaliDate } from '@/lib/csv'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

const STATUS_KEYS: Record<
   string,
   'statusPaid' | 'statusProcessing' | 'statusFailed' | 'statusDenied'
> = {
   Paid: 'statusPaid',
   Processing: 'statusProcessing',
   Failed: 'statusFailed',
   Denied: 'statusDenied',
}

export default async function PaymentPage({
   params,
}: Readonly<{
   params: Promise<{ paymentId: string }>
}>) {
   await requireAdminPagePermission('payments')
   const [{ paymentId }, t] = await Promise.all([
      params,
      getTranslations(MESSAGE_NAMESPACE.adminPayments),
   ])

   /* Same trimmed select as the API: cardPan/cardHash/paymentUrl never
      reach a payments:read holder (batch 1). */
   const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      select: {
         id: true,
         number: true,
         status: true,
         refId: true,
         fee: true,
         isSuccessful: true,
         payable: true,
         createdAt: true,
         updatedAt: true,
         provider: { select: { id: true, code: true, title: true } },
         order: { select: { id: true, number: true, status: true } },
         user: { select: { id: true, name: true, email: true } },
      },
   })

   if (!payment) notFound()

   const nf = new Intl.NumberFormat('fa-IR')
   const rows: { label: string; value: React.ReactNode }[] = [
      { label: t('detailNumber'), value: `#${nf.format(payment.number)}` },
      {
         label: t('detailStatus'),
         value: (
            <StatusBadge status={paymentStatusTone(payment.status)}>
               {t(STATUS_KEYS[payment.status] ?? 'statusProcessing')}
            </StatusBadge>
         ),
      },
      {
         label: t('colSuccessful'),
         value: payment.isSuccessful
            ? t('detailSuccessful')
            : t('detailUnsuccessful'),
      },
      { label: t('detailAmount'), value: nf.format(payment.payable) },
      { label: t('detailFee'), value: nf.format(payment.fee ?? 0) },
      { label: t('detailRefId'), value: payment.refId ?? '—' },
      {
         label: t('detailProvider'),
         value: payment.provider?.title ?? payment.provider?.code ?? '—',
      },
      {
         label: t('detailOrder'),
         value: payment.order ? (
            <Link
               className="text-primary underline-offset-4 hover:underline"
               href={`/admin/orders/${payment.order.id}`}
            >
               #{nf.format(payment.order.number)}
            </Link>
         ) : (
            '—'
         ),
      },
      {
         label: t('detailCustomer'),
         value: payment.user ? (
            <Link
               className="text-primary underline-offset-4 hover:underline"
               href={`/admin/users/${payment.user.id}`}
            >
               {payment.user.name ?? payment.user.email ?? '—'}
            </Link>
         ) : (
            '—'
         ),
      },
      {
         label: t('detailCreatedAt'),
         value: formatJalaliDate(payment.createdAt),
      },
      {
         label: t('detailUpdatedAt'),
         value: formatJalaliDate(payment.updatedAt),
      },
   ]

   return (
      <div className="block space-y-4 my-6">
         <AdminPageHeader
            title={t('detailTitle')}
            description={t('detailDesc')}
         />
         <Separator />
         <dl className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((row) => (
               <div key={row.label} className="min-w-0 space-y-1">
                  <dt className="text-xs text-muted-foreground">{row.label}</dt>
                  <dd className="truncate text-sm font-medium">{row.value}</dd>
               </div>
            ))}
         </dl>
      </div>
   )
}
