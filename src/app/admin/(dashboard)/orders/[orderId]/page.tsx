import {
   StatusBadge,
   orderStatusTone,
} from '@/components/admin/ui/status-badge'
import { OrderTimeline } from '@/components/notifications/order-timeline'
import { readAddressSnapshot } from '@/lib/address-snapshot'
import { formatAddressLine } from '@/lib/format-address'
import { ORDER_STATUS_LABELS, type OrderStatus } from '@/lib/order-status'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { cn } from '@/lib/utils'
import {
   BanknoteIcon,
   CalendarDaysIcon,
   CheckIcon,
   CircleDollarSignIcon,
   MapPinIcon,
   PackageIcon,
   PhoneIcon,
   ReceiptTextIcon,
   TruckIcon,
   UserRoundIcon,
   XIcon,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { OrderForm } from './components/order-form'
import { RefundPanel } from './components/refund-panel'

export const dynamic = 'force-dynamic'

const CONTRACT_ORDERS = 'orders' as const

const nf = new Intl.NumberFormat('fa-IR')
const money = (value: number) => `${nf.format(Math.round(value))} تومان`
const dateTime = (value: Date) =>
   new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
   }).format(value)

const STEPS = [
   { key: 'created', label: 'ثبت سفارش' },
   { key: 'payment', label: 'پرداخت' },
   { key: 'processing', label: 'پردازش' },
   { key: 'shipped', label: 'ارسال' },
   { key: 'delivered', label: 'تحویل' },
] as const

function reachedStep(status: string, isPaid: boolean, isCod: boolean) {
   switch (status) {
      case 'Delivered':
      case 'ReturnProcessing':
      case 'ReturnCompleted': {
         return 4
      }
      case 'Shipped': {
         return 3
      }
      case 'Processing': {
         return 2
      }
      case 'PendingPayment': {
         return isPaid || isCod ? 1 : 0
      }
      default: {
         return isPaid || isCod ? 2 : 0
      }
   }
}

function Stepper({
   status,
   isPaid,
   isCod,
}: Readonly<{ status: string; isPaid: boolean; isCod: boolean }>) {
   const terminal = [
      'Cancelled',
      'Denied',
      'RefundProcessing',
      'RefundCompleted',
   ].includes(status)
   /* A cancelled/denied order never progressed: red checks and a filled
      track into «پردازش» claimed the opposite. It renders as a neutral
      terminal state — muted steps, no checks, no filled connectors. */
   const cancelled = status === 'Cancelled' || status === 'Denied'
   const reached = cancelled ? -1 : reachedStep(status, isPaid, isCod)
   return (
      <div className="min-w-0">
         <ol className="grid grid-cols-5 gap-1 sm:gap-2">
            {STEPS.map((step, index) => {
               const done =
                  !cancelled && (index < reached || status === 'Delivered')
               const current = index === reached && !terminal
               let circleClass = 'bg-muted text-muted-foreground'
               if (done) circleClass = 'bg-digikala text-digikala-foreground'
               else if (current)
                  circleClass =
                     'bg-digikala-soft text-digikala ring-digikala-soft'
               return (
                  <li key={step.key} className="relative min-w-0 text-center">
                     {index > 0 ? (
                        <span
                           aria-hidden
                           className={cn(
                              'absolute top-4 start-0 h-0.5 w-1/2 -translate-x-0',
                              index <= reached ? 'bg-digikala' : 'bg-border'
                           )}
                        />
                     ) : null}
                     {index < STEPS.length - 1 ? (
                        <span
                           aria-hidden
                           className={cn(
                              'absolute top-4 end-0 h-0.5 w-1/2',
                              index < reached ? 'bg-digikala' : 'bg-border'
                           )}
                        />
                     ) : null}
                     <span
                        className={cn(
                           'relative z-10 mx-auto flex size-8 items-center justify-center rounded-full text-xs font-bold ring-4 ring-card',
                           circleClass
                        )}
                     >
                        {done ? (
                           <CheckIcon className="size-4" aria-hidden />
                        ) : (
                           nf.format(index + 1)
                        )}
                     </span>
                     <span
                        className={cn(
                           'mt-1.5 block truncate text-2xs font-semibold sm:text-xs',
                           done || current
                              ? 'text-foreground'
                              : 'text-muted-foreground'
                        )}
                     >
                        {step.label}
                        {step.key === 'payment' && isCod && !isPaid
                           ? ' در محل'
                           : ''}
                     </span>
                  </li>
               )
            })}
         </ol>
         {terminal ? (
            <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-center text-sm font-semibold text-destructive">
               <XIcon className="size-4" aria-hidden />
               {ORDER_STATUS_LABELS[status as OrderStatus] ?? status}
            </p>
         ) : null}
      </div>
   )
}

function Row({
   label,
   value,
   strong,
   tone,
}: Readonly<{
   label: string
   value: string
   strong?: boolean
   tone?: string
}>) {
   return (
      <div
         className={cn(
            'flex items-center justify-between gap-3 py-1.5 text-sm',
            strong && 'border-t border-border pt-2.5 text-base font-extrabold'
         )}
      >
         <span className="text-muted-foreground">{label}</span>
         <span className={cn('tabular-nums font-semibold', tone)}>{value}</span>
      </div>
   )
}

interface OrderLine {
   id: string
   productId: string
   count: number
   price: number
   discount: number
   variantId: string | null
   variantTitle: string | null
   product: {
      title: string
      images: string[]
      brand: { title: string } | null
   }
}

function OrderContents({
   items,
   variantById,
}: Readonly<{
   items: OrderLine[]
   variantById: Map<string, { sku: string | null; image: string | null }>
}>) {
   return (
      <ul className="divide-y divide-border px-4 sm:px-5">
         {items.map((item) => {
            const variant = item.variantId
               ? variantById.get(item.variantId)
               : undefined
            const image = variant?.image ?? item.product.images?.[0] ?? null
            const unit = item.price - item.discount
            return (
               <li key={item.id} className="flex min-w-0 gap-3 py-4 sm:gap-4">
                  <Link
                     href={`/admin/products/${item.productId}`}
                     className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-muted sm:size-24"
                  >
                     {image ? (
                        <Image
                           src={image}
                           alt={item.product.title}
                           fill
                           sizes="96px"
                           className="object-cover"
                        />
                     ) : (
                        <span className="flex size-full items-center justify-center text-muted-foreground">
                           <PackageIcon className="size-8" aria-hidden />
                        </span>
                     )}
                     <span className="absolute bottom-1 start-1 rounded-full bg-card px-1.5 py-0.5 text-2xs font-bold shadow">
                        ×{nf.format(item.count)}
                     </span>
                  </Link>
                  <div className="min-w-0 flex-1">
                     <Link
                        href={`/admin/products/${item.productId}`}
                        className="font-bold break-words hover:text-digikala"
                     >
                        {item.product.title}
                     </Link>
                     <div className="mt-1 flex flex-wrap gap-1.5">
                        {item.variantTitle ? (
                           <span className="rounded-full bg-digikala-soft px-2 py-0.5 text-2xs font-semibold text-digikala">
                              {item.variantTitle}
                           </span>
                        ) : null}
                        {item.product.brand?.title ? (
                           <span className="rounded-full bg-muted px-2 py-0.5 text-2xs font-semibold text-muted-foreground">
                              {item.product.brand.title}
                           </span>
                        ) : null}
                        {variant?.sku ? (
                           <span
                              dir="ltr"
                              className="rounded-full bg-muted px-2 py-0.5 text-2xs font-semibold text-muted-foreground"
                           >
                              SKU: {variant.sku}
                           </span>
                        ) : null}
                     </div>
                     <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
                        <div>
                           <dt className="text-muted-foreground">قیمت واحد</dt>
                           <dd className="font-semibold tabular-nums">
                              {item.discount > 0 ? (
                                 <>
                                    <s className="me-1 text-muted-foreground">
                                       {nf.format(item.price)}
                                    </s>
                                    {nf.format(unit)}
                                 </>
                              ) : (
                                 nf.format(unit)
                              )}{' '}
                              تومان
                           </dd>
                        </div>
                        <div>
                           <dt className="text-muted-foreground">تخفیف کالا</dt>
                           <dd className="font-semibold tabular-nums text-success">
                              {item.discount > 0
                                 ? money(item.discount * item.count)
                                 : '—'}
                           </dd>
                        </div>
                        <div>
                           <dt className="text-muted-foreground">تعداد</dt>
                           <dd className="font-semibold tabular-nums">
                              {nf.format(item.count)} عدد
                           </dd>
                        </div>
                        <div>
                           <dt className="text-muted-foreground">جمع قلم</dt>
                           <dd className="font-extrabold tabular-nums">
                              {money(unit * item.count)}
                           </dd>
                        </div>
                     </dl>
                  </div>
               </li>
            )
         })}
      </ul>
   )
}

interface SidebarOrder {
   user: {
      id: string
      name: string | null
      username: string | null
      phone: string | null
      email: string | null
   }
   discount: number
   discountCode: { code: string } | null
   shipping: number
   tax: number
   taxRateSnapshot: number | null
   payable: number
   isPaid: boolean
}

function OrderSidebar({
   order,
   address,
   shippingLabel,
   paymentStateText,
   linesTotal,
   successfulRefId,
}: Readonly<{
   order: SidebarOrder
   address: {
      province: string | null
      city: string
      address: string
      postalCode: string
      phone: string
   } | null
   shippingLabel: string
   paymentStateText: string
   linesTotal: number
   successfulRefId: string | null
}>) {
   return (
      <div className="min-w-0 space-y-4">
         <section className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="flex items-center gap-2 font-extrabold">
               <UserRoundIcon className="size-5 text-digikala" aria-hidden />
               مشتری و نشانی تحویل
            </h2>
            <div className="mt-3 flex items-center gap-3">
               <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-digikala-soft text-lg font-extrabold text-digikala">
                  {(order.user.name ?? order.user.username ?? '؟').slice(0, 1)}
               </span>
               <div className="min-w-0">
                  <Link
                     href={`/admin/users/${order.user.id}`}
                     className="font-bold break-words hover:text-digikala"
                  >
                     {order.user.name ?? 'بدون نام'}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                     {order.user.username
                        ? `نام کاربری: ${order.user.username}`
                        : 'بدون نام کاربری'}
                  </p>
               </div>
            </div>
            <dl className="mt-3 space-y-1.5 text-sm">
               <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">موبایل حساب</dt>
                  <dd dir="ltr" className="font-semibold tabular-nums">
                     {order.user.phone ?? '—'}
                  </dd>
               </div>
               <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">ایمیل</dt>
                  <dd dir="ltr" className="min-w-0 truncate font-semibold">
                     {order.user.email ?? '—'}
                  </dd>
               </div>
            </dl>
            {address ? (
               <div className="mt-3 rounded-2xl bg-muted p-3 text-sm leading-7">
                  <p className="flex gap-1.5">
                     <MapPinIcon
                        className="mt-1 size-4 shrink-0 text-digikala"
                        aria-hidden
                     />
                     <span className="min-w-0 break-words">
                        {formatAddressLine(address)}
                     </span>
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-4 text-muted-foreground">
                     <span>
                        کد پستی:{' '}
                        <span dir="ltr" className="tabular-nums">
                           {address.postalCode}
                        </span>
                     </span>
                     <span className="inline-flex items-center gap-1">
                        <PhoneIcon className="size-3.5" aria-hidden />
                        <span dir="ltr" className="tabular-nums">
                           {address.phone}
                        </span>
                     </span>
                  </p>
               </div>
            ) : (
               <p className="mt-3 rounded-2xl bg-muted p-3 text-sm text-muted-foreground">
                  نشانی تحویل ثبت نشده است.
               </p>
            )}
         </section>

         <section className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="flex items-center gap-2 font-extrabold">
               <CircleDollarSignIcon
                  className="size-5 text-digikala"
                  aria-hidden
               />
               صورت‌حساب
            </h2>
            <div className="mt-2">
               <Row label="جمع کالاها" value={money(linesTotal)} />
               {order.discount > 0 ? (
                  <Row
                     label={
                        order.discountCode
                           ? `تخفیف (کد ${order.discountCode.code})`
                           : 'تخفیف سفارش'
                     }
                     value={`− ${money(order.discount)}`}
                     tone="text-success"
                  />
               ) : null}
               <Row
                  label={`ارسال (${shippingLabel})`}
                  value={
                     order.shipping === 0
                        ? 'پس‌کرایه — هنگام تحویل'
                        : money(order.shipping)
                  }
               />
               <Row
                  label={
                     order.taxRateSnapshot
                        ? `مالیات (${nf.format(Math.round(order.taxRateSnapshot * 100))}٪)`
                        : 'مالیات'
                  }
                  value={money(order.tax)}
               />
               <Row label="مبلغ نهایی" value={money(order.payable)} strong />
               <Row
                  label="وضعیت پرداخت"
                  value={paymentStateText}
                  tone={order.isPaid ? 'text-success' : undefined}
               />
               {successfulRefId ? (
                  <Row label="کد پیگیری پرداخت" value={successfulRefId} />
               ) : null}
            </div>
         </section>
      </div>
   )
}

export default async function OrderDetailPage({
   params,
}: Readonly<{ params: Promise<{ orderId: string }> }>) {
   await requireAdminPagePermission(CONTRACT_ORDERS)
   const { orderId } = await params
   const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
         address: true,
         discountCode: true,
         /* Minimal customer select: the full row carries credential
            hashes, and the whole order is handed to a client component. */
         user: {
            select: {
               id: true,
               name: true,
               username: true,
               phone: true,
               email: true,
            },
         },
         payments: {
            include: { provider: { select: { id: true, title: true } } },
         },
         orderItems: {
            include: {
               product: { include: { brand: true, categories: true } },
            },
         },
         refund: true,
         events: { orderBy: { createdAt: 'asc' } },
      },
   })
   if (!order) notFound()

   const variantIds = order.orderItems
      .map((item) => item.variantId)
      .filter((id): id is string => id !== null)
   const variants =
      variantIds.length > 0
         ? await prisma.productVariant.findMany({
              where: { id: { in: variantIds } },
              select: { id: true, sku: true, image: true },
           })
         : []
   const variantById = new Map(variants.map((v) => [v.id, v]))

   const snapshot = readAddressSnapshot(order.shippingAddressSnapshot)
   const address = snapshot ?? order.address
   const isCod = order.paymentMethodName === 'پرداخت در محل'
   const paymentLabel =
      order.paymentMethodName ??
      order.payments.find((p) => p.isSuccessful)?.provider?.title ??
      (order.isPaid ? 'پرداخت آنلاین' : 'در انتظار پرداخت آنلاین')
   const shippingLabel = order.shippingMethodName ?? 'ارسال فروشگاه'
   const itemCount = order.orderItems.reduce((sum, i) => sum + i.count, 0)
   const linesTotal = order.orderItems.reduce(
      (sum, i) => sum + (i.price - i.discount) * i.count,
      0
   )
   const successfulPayment = order.payments.find((p) => p.isSuccessful)
   let paidText = 'پرداخت‌نشده'
   if (order.isPaid) paidText = 'پرداخت‌شده'
   else if (isCod) paidText = 'هنگام تحویل پرداخت می‌شود'
   let paymentStateText = 'پرداخت‌نشده'
   if (order.isPaid) paymentStateText = `پرداخت‌شده — ${paymentLabel}`
   else if (isCod) paymentStateText = 'پرداخت در محل — پرداخت‌نشده'

   return (
      <div className="min-w-0 space-y-4 pb-12 sm:space-y-5">
         {/* Hero */}
         <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
            <div className="bg-hero-wash px-4 py-5 sm:px-6 sm:py-6">
               <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                     <p className="flex items-center gap-1.5 text-xs font-semibold text-digikala">
                        <ReceiptTextIcon className="size-4" aria-hidden />
                        سفارش فروشگاه
                     </p>
                     <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                        سفارش #{nf.format(order.number)}
                     </h1>
                     <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                           <CalendarDaysIcon className="size-4" aria-hidden />
                           {dateTime(order.createdAt)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                           <PackageIcon className="size-4" aria-hidden />
                           {nf.format(itemCount)} کالا
                        </span>
                     </p>
                  </div>
                  <div className="text-end">
                     <StatusBadge status={orderStatusTone(order.status)}>
                        {ORDER_STATUS_LABELS[order.status] ?? order.status}
                     </StatusBadge>
                     <p className="mt-2 text-2xl font-extrabold tabular-nums">
                        {money(order.payable)}
                     </p>
                     <p
                        className={cn(
                           'text-xs font-semibold',
                           order.isPaid
                              ? 'text-success'
                              : 'text-warning-foreground'
                        )}
                     >
                        {paidText}
                     </p>
                  </div>
               </div>
               <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-semibold shadow-sm">
                     <TruckIcon className="size-4 text-digikala" aria-hidden />
                     {shippingLabel}
                     {order.shipping === 0 ? ' — هزینه هنگام تحویل' : ''}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-semibold shadow-sm">
                     <BanknoteIcon
                        className="size-4 text-digikala"
                        aria-hidden
                     />
                     {paymentLabel}
                  </span>
                  {order.shippingTrackingNumber ? (
                     <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-semibold shadow-sm">
                        کد رهگیری:{' '}
                        <span dir="ltr" className="tabular-nums">
                           {order.shippingTrackingNumber}
                        </span>
                     </span>
                  ) : null}
                  <Link
                     href={`/admin/orders/${order.id}/invoice`}
                     className="inline-flex items-center gap-1.5 rounded-full bg-digikala px-3 py-1.5 text-xs font-bold text-digikala-foreground shadow-sm"
                  >
                     <ReceiptTextIcon className="size-4" aria-hidden />
                     فاکتور فروش
                  </Link>
               </div>
            </div>
            <div className="px-4 py-4 sm:px-6">
               <Stepper
                  status={order.status}
                  isPaid={order.isPaid}
                  isCod={isCod}
               />
            </div>
         </section>

         <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-3">
            {/* Contents */}
            <section className="min-w-0 overflow-hidden rounded-3xl border border-border bg-card shadow-sm xl:col-span-2">
               <header className="flex items-center justify-between gap-2 px-4 pt-4 sm:px-5">
                  <h2 className="flex items-center gap-2 font-extrabold">
                     <PackageIcon
                        className="size-5 text-digikala"
                        aria-hidden
                     />
                     محتویات سفارش
                  </h2>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                     {nf.format(order.orderItems.length)} قلم —{' '}
                     {nf.format(itemCount)} عدد
                  </span>
               </header>
               <OrderContents
                  items={order.orderItems}
                  variantById={variantById}
               />
               {order.orderItems.length === 0 ? (
                  <p className="px-5 pb-5 text-sm text-muted-foreground">
                     قلمی برای این سفارش ثبت نشده است.
                  </p>
               ) : null}
            </section>

            <OrderSidebar
               order={order}
               address={address}
               shippingLabel={shippingLabel}
               paymentStateText={paymentStateText}
               linesTotal={linesTotal}
               successfulRefId={successfulPayment?.refId ?? null}
            />
         </div>

         {/* Actions + timeline share a row on wide screens instead of two
             full-width cards with mostly empty space. */}
         <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-2">
            <section className="min-w-0 rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-5">
               <h2 className="font-extrabold">مدیریت سفارش</h2>
               <p className="mt-0.5 text-sm text-muted-foreground">
                  تغییر وضعیت، کد رهگیری و لغو سفارش — همه در روند سفارش ثبت و
                  به مشتری و همکاران اعلان می‌شود.
               </p>
               <div className="mt-3">
                  <OrderForm initialData={order} />
               </div>
            </section>

            <OrderTimeline events={order.events} />
         </div>

         {order.refund ? (
            <section className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-5">
               <RefundPanel
                  orderId={order.id}
                  orderStatus={order.status}
                  refund={{
                     id: order.refund.id,
                     amount: order.refund.amount,
                     reason: order.refund.reason,
                     createdAt: order.refund.createdAt.toISOString(),
                     updatedAt: order.refund.updatedAt.toISOString(),
                  }}
               />
            </section>
         ) : null}
      </div>
   )
}
