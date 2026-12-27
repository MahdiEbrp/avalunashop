'use client'

import { OrderTimeline } from '@/components/notifications/order-timeline'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Loader } from '@/components/ui/loader'
import { useAuthenticated } from '@/hooks/useAuthentication'
import { readAddressSnapshot } from '@/lib/address-snapshot'
import { formatAddressLine } from '@/lib/format-address'
import { ORDER_STATUS_LABELS, type OrderStatus } from '@/lib/order-status'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { format } from 'date-fns-jalali'
import {
   CheckCircle2Icon,
   CircleIcon,
   PackageCheckIcon,
   TruckIcon,
} from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Link from 'next/link'
import { use, useCallback, useEffect, useState } from 'react'

import { UserCombobox } from '../../components/switcher'
import { RefundSection } from './components/refund-section'

const IDLE = 'idle' as const
const TOMAN = 'toman' as const
const LOADING = 'loading' as const
const HTTP_GET_METHOD = 'GET' as const
const HTTP_UNAUTHORIZED_STATUS = 401
const UNAUTHORIZED = 'unauthorized' as const
const HTTP_NOT_FOUND_STATUS = 404
const NOT_FOUND = 'not-found' as const
const ERROR = 'error' as const
const READY = 'ready' as const
const LOGIN_BUTTON = 'loginButton' as const
const STRING_DATE_FORMAT_NEW_DATE_OR = 'PP' as const
const EMPTY_VALUE_MARKER = '—' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_profile_orders_orderId_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface OrderLineItem {
   count: number
   price: number
   discount: number
   product: { title: string }
}

export interface OrderTrackingView {
   id: string
   number?: number
   status: string
   isPaid?: boolean
   payable?: number
   shipping?: number
   createdAt?: string
   shippingTrackingNumber: string | null
   shippingCarrierName: string | null
   shippingMethodName: string | null
   paymentMethodName?: string | null
   shippingAddressSnapshot?: unknown
   refund?: {
      id: string
      amount: number
      createdAt: string
   } | null
   orderItems?: OrderLineItem[]
   events?: {
      id: string
      type: string
      actorLabel: string | null
      note: string | null
      createdAt: string
   }[]
}

/**
 * What the page is currently showing.
 *
 * The old version called `response.json()` for every status and rendered the
 * parsed error body as if it were an order: a 404 produced an empty card, a 401
 * silently fell through to "loading…" forever, and a 500 rendered `undefined`
 * fields. Each outcome now has its own state so the customer is told what
 * happened and, when it is worth retrying, given a button that retries.
 */
type LoadState =
   'idle' | 'loading' | 'ready' | 'unauthorized' | 'not-found' | 'error'

const money = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

const ProductPage = ({ params }: { params: Promise<{ orderId: string }> }) => {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const invoiceT = useTranslations(MESSAGE_NAMESPACE.invoice)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const wishlistT = useTranslations(MESSAGE_NAMESPACE.wishlist)
   const { orderId } = use(params)
   const { authenticated } = useAuthenticated()
   const [order, setOrder] = useState<OrderTrackingView | null>(null)
   const [state, setState] = useState<LoadState>(IDLE)

   const toman = (value: number) =>
      commonT(TOMAN, { amount: money.format(Math.round(value)) })

   const fulfilmentSteps = [
      {
         status: 'Processing',
         label: t('stepPreparing'),
         icon: PackageCheckIcon,
      },
      {
         status: 'Shipped',
         label: t('stepHandedToCarrier'),
         icon: TruckIcon,
      },
      {
         status: 'Delivered',
         label: t('stepDelivered'),
         icon: CheckCircle2Icon,
      },
   ]

   const loadOrder = useCallback(async () => {
      setState(LOADING)
      try {
         const formatApiOrdersLine120 = () => {
            const formatted =
               `/api/orders/${encodeURIComponent(orderId)}` as const
            return formatted
         }
         const response = await fetch(formatApiOrdersLine120(), {
            method: HTTP_GET_METHOD,
            cache: FETCH_CACHE_NO_STORE,
         })

         if (response.status === HTTP_UNAUTHORIZED_STATUS) {
            setState(UNAUTHORIZED)
            return
         }
         if (response.status === HTTP_NOT_FOUND_STATUS) {
            setState(NOT_FOUND)
            return
         }
         /* Any other non-2xx is a server-side problem: retrying may help, so it
            must not be reported as "this order does not exist". */
         if (!response.ok) {
            setState(ERROR)
            return
         }

         setOrder((await response.json()) as OrderTrackingView)
         setState(READY)
      } catch {
         setState(ERROR)
      }
   }, [orderId])

   useEffect(() => {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- the initial
         fetch; `loadOrder` owns its own loading flag */
      if (authenticated) void loadOrder()
   }, [authenticated, loadOrder])

   const currentStep = fulfilmentSteps.findIndex(
      (step) => step.status === order?.status
   )
   const items = order?.orderItems ?? []

   function renderNotice(title: string, description: string, retry?: boolean) {
      return (
         <Card>
            <CardContent className="space-y-4 py-10 text-center">
               <p className="font-semibold">{title}</p>
               <p className="text-sm text-muted-foreground">{description}</p>
               {retry ? (
                  <Button
                     onClick={() => {
                        void loadOrder()
                     }}
                  >
                     {t('retryAction')}
                  </Button>
               ) : null}
            </CardContent>
         </Card>
      )
   }

   function renderOrderBody() {
      if (!authenticated) {
         return (
            <Card>
               <CardContent className="py-10 text-center">
                  <p className="font-semibold">{t('loginForOrder')}</p>
                  <Button asChild className="mt-4">
                     <Link href="/login">{wishlistT(LOGIN_BUTTON)}</Link>
                  </Button>
               </CardContent>
            </Card>
         )
      }
      if (state === UNAUTHORIZED) {
         return renderNotice(
            t('orderUnauthorizedTitle'),
            t('orderUnauthorizedDesc')
         )
      }
      if (state === NOT_FOUND) {
         return renderNotice(t('orderNotFoundTitle'), t('orderNotFoundDesc'))
      }
      if (state === ERROR) {
         return renderNotice(
            t('orderLoadErrorTitle'),
            t('orderLoadErrorDesc'),
            true
         )
      }
      if (state === LOADING || state === IDLE || !order) {
         return (
            <Card>
               <CardContent className="flex min-h-48 items-center justify-center">
                  <Loader />
               </CardContent>
            </Card>
         )
      }
      return (
         <div className="space-y-4">
            <Card>
               <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div>
                     <h1 className="text-lg font-bold">
                        {t('orderNumberHeading', {
                           id: order.number
                              ? money.format(order.number)
                              : order.id,
                        })}
                     </h1>
                     {order.createdAt ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                           {t('placedOn', {
                              date: format(
                                 new Date(order.createdAt),
                                 STRING_DATE_FORMAT_NEW_DATE_OR
                              ),
                           })}
                        </p>
                     ) : null}
                  </div>
                  <span className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">
                     {t('orderStatusBadge', {
                        status:
                           ORDER_STATUS_LABELS[order.status as OrderStatus] ??
                           order.status,
                     })}
                  </span>
                  <Button asChild variant="outline" size="sm">
                     <Link href={`/profile/orders/${order.id}/invoice`}>
                        {invoiceT('title')}
                     </Link>
                  </Button>
               </CardHeader>
               <CardContent>
                  <div className="grid gap-3 border-t pt-4 text-sm sm:grid-cols-2">
                     <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">
                           {t('paymentStatus')}
                        </span>
                        <strong>
                           {order.isPaid
                              ? t('paymentConfirmed')
                              : t('paymentUnconfirmed')}
                        </strong>
                     </div>
                     <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">
                           {t('colFinalAmount')}
                        </span>
                        <strong>{toman(order.payable ?? 0)}</strong>
                     </div>
                     <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">
                           {t('shippingCostLabel')}
                        </span>
                        <span>{toman(order.shipping ?? 0)}</span>
                     </div>
                  </div>
               </CardContent>
            </Card>

            {currentStep === -1 ? null : (
               <Card>
                  <CardHeader>
                     <h2 className="font-bold">
                        {t('fulfilmentStepsHeading')}
                     </h2>
                  </CardHeader>
                  <CardContent>
                     <ol className="grid gap-4 sm:grid-cols-3">
                        {fulfilmentSteps.map((step, index) => {
                           const complete = currentStep >= index
                           const StepIcon = step.icon
                           return (
                              <li
                                 key={step.status}
                                 className="flex items-center gap-3"
                              >
                                 {complete ? (
                                    <CheckCircle2Icon className="h-6 w-6 text-success" />
                                 ) : (
                                    <CircleIcon className="h-6 w-6 text-muted-foreground/40" />
                                 )}
                                 <span
                                    className={
                                       complete
                                          ? 'text-sm font-semibold text-foreground'
                                          : 'text-sm text-muted-foreground'
                                    }
                                 >
                                    {step.label}
                                 </span>
                                 <StepIcon className="ms-auto hidden h-4 w-4 text-muted-foreground sm:block" />
                              </li>
                           )
                        })}
                     </ol>
                  </CardContent>
               </Card>
            )}

            <Card>
               <CardHeader>
                  <h2 className="font-bold">{t('shippingInfoHeading')}</h2>
               </CardHeader>
               <CardContent>
                  <div className="space-y-3 text-sm">
                     <OrderAddress value={order.shippingAddressSnapshot} />
                     <div>
                        {t('shippingMethodLine', {
                           method:
                              order.shippingMethodName ?? EMPTY_VALUE_MARKER,
                        })}
                     </div>
                     {order.paymentMethodName && (
                        <div>
                           {t('paymentMethodLine', {
                              method: order.paymentMethodName,
                           })}
                        </div>
                     )}
                     <div>
                        {t('shippingCarrierLine', {
                           carrier:
                              order.shippingCarrierName ?? EMPTY_VALUE_MARKER,
                        })}
                     </div>
                     <div className="rounded-xl border border-border bg-muted/40 p-4">
                        <span className="font-semibold">
                           {t('trackingCodeLabel')}
                        </span>
                        {order.shippingTrackingNumber ? (
                           <p
                              dir="ltr"
                              className="mt-3 select-all break-all text-left font-mono text-base"
                           >
                              {order.shippingTrackingNumber}
                           </p>
                        ) : (
                           <p className="mt-2 text-xs leading-6 text-muted-foreground">
                              {t('trackingNotRegistered')}
                           </p>
                        )}
                     </div>
                  </div>
               </CardContent>
            </Card>

            <Card>
               <CardHeader>
                  <h2 className="font-bold">{t('orderItemsHeading')}</h2>
               </CardHeader>
               <CardContent className="space-y-3">
                  {items.map((item, index) => {
                     const formatItemProductTitleIndexLine359 = () => {
                        const formatted =
                           `${item.product.title}-${index}` as const
                        return formatted
                     }
                     return (
                        <div
                           key={formatItemProductTitleIndexLine359()}
                           className="flex items-center justify-between gap-3 border-b border-border/60 pb-3 text-sm last:border-0 last:pb-0"
                        >
                           <span>
                              {item.product.title}{' '}
                              <span className="text-muted-foreground">
                                 {runtimeT('textLine343')}
                                 {money.format(item.count)}
                              </span>
                           </span>
                           <strong className="whitespace-nowrap">
                              {toman(item.count * (item.price - item.discount))}
                           </strong>
                        </div>
                     )
                  })}
               </CardContent>
            </Card>

            <OrderTimeline events={order.events ?? []} />

            <RefundSection
               order={{
                  id: order.id,
                  status: order.status,
                  isPaid: order.isPaid ?? false,
                  payable: order.payable ?? 0,
                  refund: order.refund ?? null,
               }}
               onChanged={() => {
                  void loadOrder()
               }}
            />
         </div>
      )
   }

   return (
      <div dir="rtl" className="pb-8">
         <div className="mb-4 flex items-center justify-between">
            <UserCombobox initialValue="/profile/orders" />
            <Link
               href="/profile/orders"
               className="text-sm text-primary hover:underline"
            >
               {t('backToOrders')}
            </Link>
         </div>
         {renderOrderBody()}
      </div>
   )
}

export default ProductPage

function OrderAddress({ value }: Readonly<{ value: unknown }>) {
   const snapshot = readAddressSnapshot(value)
   return snapshot ? (
      <p>
         {formatAddressLine(snapshot)}
         {runtimeT('textLine393_2')} {snapshot.postalCode}
      </p>
   ) : (
      <p className="text-muted-foreground">{runtimeT('textLine397')}</p>
   )
}
