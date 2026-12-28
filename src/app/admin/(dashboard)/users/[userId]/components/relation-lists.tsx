'use client'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import hardcodeMessages from '@/message/fa.json'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'

const NUMERIC = 'numeric' as const
const VALUE_2_DIGIT = '2-digit' as const
const EMPTY_VALUE_MARKER = '—' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_users_userId_components_relation_lists' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The three read-only tabs on a customer's file: addresses, payments, reviews.
 *
 * They are one component because they are one problem — a list of rows loaded
 * on a tab, with an empty state that says *which* empty it is. The alternative,
 * three near-identical files, is how the empty state of one of them ends up
 * saying «مشتری سفارشی ندارد» on the reviews tab.
 *
 * Nothing here edits. An address is edited by the customer on the storefront;
 * a payment is what the gateway reported and is not ours to change; a review is
 * the customer's words. The pane's job is to let an operator *see* what the
 * customer sees, so a support call can be answered without impersonating them.
 */
export interface AddressRow {
   id: string
   address: string
   city: string
   postalCode: string
   phone: string
   createdAt: Date | string
}

export interface PaymentRow {
   id: string
   number: number
   payable: number
   isSuccessful: boolean
   status: string
   refId: string
   createdAt: Date | string
}

export interface ReviewRow {
   id: string
   rating: number
   text: string
   product: { title: string } | null
   createdAt: Date | string
}

const money = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
   maximumFractionDigits: 0,
})
const date = new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE, {
   year: NUMERIC,
   month: VALUE_2_DIGIT,
   day: VALUE_2_DIGIT,
   timeZone: TEHRAN_TIME_ZONE,
})

const asDate = (value: Date | string) =>
   typeof value === 'string' ? new Date(value) : value

export function AddressList({ rows }: Readonly<{ rows: AddressRow[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   if (rows.length === 0) return <Empty>{t('addressesEmpty')}</Empty>

   return (
      <ul className="divide-y divide-border rounded-xl border border-border">
         {rows.map((row) => (
            <li key={row.id} className="space-y-1 p-3 text-sm">
               <p className="font-medium">{row.address}</p>
               <p className="text-xs text-muted-foreground">
                  {t('addressMeta', {
                     city: row.city,
                     postal: row.postalCode || EMPTY_VALUE_MARKER,
                  })}
               </p>
               <p className="text-xs tabular-nums text-muted-foreground">
                  {row.phone}
                  {runtimeT('textLine72')}
                  {date.format(asDate(row.createdAt))}
               </p>
            </li>
         ))}
      </ul>
   )
}

export function PaymentList({ rows }: Readonly<{ rows: PaymentRow[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   if (rows.length === 0) return <Empty>{t('paymentsEmpty')}</Empty>

   return (
      <ul className="divide-y divide-border rounded-xl border border-border">
         {rows.map((row) => (
            <li
               key={row.id}
               className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-3 text-sm"
            >
               <span className="font-medium tabular-nums">
                  {money.format(row.payable)} {t('currencyUnit')}
               </span>
               {/* The status is the gateway's word, not ours; it is shown
                  verbatim rather than mapped, because a translation that
                  disagrees with the provider's report is worse than an
                  untranslated one. */}
               <span className="text-xs text-muted-foreground">
                  {row.status}
               </span>
               <span className="text-xs text-muted-foreground">
                  {t('paymentRef', { ref: row.refId })}
               </span>
               <span className="ms-auto text-xs tabular-nums text-muted-foreground">
                  {date.format(asDate(row.createdAt))}
               </span>
            </li>
         ))}
      </ul>
   )
}

export function ReviewList({ rows }: Readonly<{ rows: ReviewRow[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   if (rows.length === 0) return <Empty>{t('reviewsEmpty')}</Empty>

   return (
      <ul className="divide-y divide-border rounded-xl border border-border">
         {rows.map((row) => (
            <li key={row.id} className="space-y-1 p-3 text-sm">
               <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                     {row.product?.title ?? EMPTY_VALUE_MARKER}
                  </span>
                  <span className="text-xs tabular-nums text-tone-warning">
                     {t('reviewRating', { rating: money.format(row.rating) })}
                  </span>
                  <span className="ms-auto text-xs tabular-nums text-muted-foreground">
                     {date.format(asDate(row.createdAt))}
                  </span>
               </div>
               <p className="text-xs leading-relaxed text-muted-foreground">
                  {row.text}
               </p>
            </li>
         ))}
      </ul>
   )
}

function Empty({ children }: Readonly<{ children: React.ReactNode }>) {
   return (
      <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
         {children}
      </p>
   )
}
