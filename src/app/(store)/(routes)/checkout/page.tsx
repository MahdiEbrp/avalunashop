'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ControlInput } from '@/components/ui/control-input'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LocationPicker } from '@/components/ui/location-picker'
import { Textarea } from '@/components/ui/textarea'
import {
   normalizeIranianMobile,
   normalizeIranianPostalCode,
   normalizePersianText,
} from '@/lib/address'
import { lineUnitSale } from '@/lib/mini-cart'
import { roundToman } from '@/lib/money'
import { DEFAULT_COD_PAYMENT_TITLE } from '@/lib/payment-methods'
import { redirectToPayment } from '@/lib/payments/redirect'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { DEFAULT_TAX_RATE, taxRatePercent } from '@/lib/tax-rate'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import { CartContextProvider, useCartContext } from '@/state/Cart'
import { UserContextProvider, useUserContext } from '@/state/User'
import { createTranslator, useTranslations } from 'next-intl'
import Link from 'next/link'
import {
   useEffect,
   useMemo,
   useRef,
   useState,
   useSyncExternalStore,
} from 'react'

const PERSIAN_LOCALE = 'fa' as const
const CHECKOUT = 'checkout' as const
const COMMON = 'common' as const
const ERR_INVALID_DISCOUNT = 'errInvalidDiscount' as const
const ERR_EMPTY_CART = 'errEmptyCart' as const
const ERR_ADDRESS_REQUIRED = 'errAddressRequired' as const
const ERR_ADDRESS_NOT_FOUND = 'errAddressNotFound' as const
const ERR_SHIPPING_REQUIRED = 'errShippingRequired' as const
const ERR_SHIPPING_UNAVAILABLE = 'errShippingUnavailable' as const
const ERR_CITY_NOT_SUPPORTED = 'errCityNotSupported' as const
const ERR_INVALID_ORDER = 'errInvalidOrder' as const
const ERR_ORDER_KEY_CONFLICT = 'errOrderKeyConflict' as const
const IDEMPOTENCY_KEY_CONFLICT = 'IDEMPOTENCY_KEY_CONFLICT' as const
const REQUEST_ALREADY_SENT = 'REQUEST_ALREADY_SENT' as const
const ERR_INSUFFICIENT_STOCK = 'errInsufficientStock' as const
const ERR_PAYMENT_METHOD_UNAVAILABLE = 'errPaymentMethodUnavailable' as const
const ERR_NO_PAYMENT_METHOD = 'errNoPaymentMethod' as const
const PAYMENT_METHOD_UNAVAILABLE = 'PAYMENT_METHOD_UNAVAILABLE' as const
const NO_PAYMENT_METHOD_AVAILABLE = 'NO_PAYMENT_METHOD_AVAILABLE' as const
const COD = 'cod' as const
const GATEWAY = 'gateway' as const
const NONE_KIND = 'none' as const
const HTTP_CONFLICT_STATUS = 409
const ERR_ORDER_SUBMIT_FAILED = 'errOrderSubmitFailed' as const
const TOMAN = 'toman' as const
const FREE = 'Free' as const
const FREE_ABOVE = 'FreeAbove' as const
const CARRIER_CITY_CODE_MISSING_2 = 'CARRIER_CITY_CODE_MISSING' as const
const CITY_NOT_SUPPORTED_2 = 'CITY_NOT_SUPPORTED' as const
const NOTE_CITY_UNSUPPORTED = 'noteCityUnsupported' as const
const NOTE_CARRIER_OFFLINE = 'noteCarrierOffline' as const
const FREE_2 = 'free' as const
const NOTE_FREE_ABOVE = 'noteFreeAbove' as const
const LOADING = 'loading' as const
const FAILED = 'failed' as const
const NONE = 'none' as const
const LIST = 'list' as const
const BLOCKED = 'blocked' as const
const POPSTATE = 'popstate' as const
const PAYMENT = 'payment' as const
const SUCCESS = 'success' as const
const ORDER_ID = 'orderId' as const
const NOTICE_MISSING_ORDER_ID = 'noticeMissingOrderId' as const
const NOTICE_PAYMENT_FAILED = 'noticePaymentFailed' as const
const PENDING = 'pending' as const
const NOTICE_PAYMENT_PENDING = 'noticePaymentPending' as const
const SUBMIT_PENDING = 'submitPending' as const
const SUBMIT_REDIRECTING = 'submitRedirecting' as const
const SUBMIT_PAY = 'submitPay' as const
const TABAPAY_AMOUNT_OUT_OF_RANGE_2 = 'TABAPAY_AMOUNT_OUT_OF_RANGE' as const
const ERR_AMOUNT_RANGE = 'errAmountRange' as const
const TABAPAY_NOT_CONFIGURED_2 = 'TABAPAY_NOT_CONFIGURED' as const
const ERR_GATEWAY_NOT_CONFIGURED = 'errGatewayNotConfigured' as const
const ERR_GATEWAY_CONNECT_FAILED = 'errGatewayConnectFailed' as const
const API_ORDERS = '/api/orders' as const
const API_ADDRESSES = '/api/addresses' as const
const API_STORE_SETTINGS = '/api/store-settings' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const API_PAYMENTS_TABAPAY = '/api/payments/tabapay' as const
const IF_PAYMENT_RESPONSE_STATU_202 = 202
const POLICY_AGREEMENT = 'policyAgreement' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_checkout_page' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface Address {
   cityId?: string
   provinceId?: string
   id: string
   address: string
   city: string
   phone: string
   postalCode: string
}

interface ShippingMethod {
   id: string
   code: string
   title: string
   description: string | null
   type: 'FlatRate' | 'Free' | 'FreeAbove' | 'CarrierCalculated' | 'Postpaid'
   amount: number
   freeAbove: number | null
   available: boolean
   unavailableReason: string | null
}

interface CartLine {
   productId: string
   count: number
   variantId?: string | null
   /** Variant override snapshot; null price/discount inherit the product. */
   variant?: {
      title: string | null
      price: number | null
      discount: number | null
   } | null
   product: { price: number; discount: number; title: string }
}

interface PaymentMethodOffer {
   kind: 'cod' | 'gateway' | 'none'
   id: string | null
   title: string | null
   description: string | null
}

interface StoreSettings {
   taxEnabled: boolean
   taxRate: number
   taxLabel: string
   paymentMethod?: PaymentMethodOffer
}

/* React 19 deprecates FormEvent; only preventDefault is used here. */
interface SubmitEvent {
   preventDefault: () => void
}

const checkoutT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: CHECKOUT,
})
const commonStaticT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})

/* The orders route answers in two shapes: plain text for the legacy errors and
   JSON for the shipping ones. Reading only one of them showed raw JSON (or the
   wrong message) to the customer. */
const ORDER_MESSAGES: Record<string, string> = {
   'Discount code is invalid or expired': checkoutT(ERR_INVALID_DISCOUNT),
   'Your cart is empty': checkoutT(ERR_EMPTY_CART),
   'A valid shipping address is required': checkoutT(ERR_ADDRESS_REQUIRED),
   'Shipping address not found': checkoutT(ERR_ADDRESS_NOT_FOUND),
   SHIPPING_METHOD_REQUIRED: checkoutT(ERR_SHIPPING_REQUIRED),
   SHIPPING_METHOD_UNAVAILABLE: checkoutT(ERR_SHIPPING_UNAVAILABLE),
   SHIPPING_NOT_AVAILABLE_FOR_CITY: checkoutT(ERR_CITY_NOT_SUPPORTED),
   INVALID_ORDER_REQUEST: checkoutT(ERR_INVALID_ORDER),
   [IDEMPOTENCY_KEY_CONFLICT]: checkoutT(ERR_ORDER_KEY_CONFLICT),
   INSUFFICIENT_STOCK: checkoutT(ERR_INSUFFICIENT_STOCK),
   [PAYMENT_METHOD_UNAVAILABLE]: checkoutT(ERR_PAYMENT_METHOD_UNAVAILABLE),
   [NO_PAYMENT_METHOD_AVAILABLE]: checkoutT(ERR_NO_PAYMENT_METHOD),
}

async function orderErrorMessage(response: Response) {
   const raw = await response.text()
   let code = raw.trim()

   try {
      const parsed = JSON.parse(raw) as { code?: unknown; message?: unknown }
      if (
         parsed?.code === REQUEST_ALREADY_SENT &&
         typeof parsed.message === 'string'
      )
         return parsed.message
      if (typeof parsed?.message === 'string') code = parsed.message
   } catch {
      /* Plain-text body; `code` already holds it. */
   }

   if (ORDER_MESSAGES[code]) return ORDER_MESSAGES[code]

   /* Still map an unexplained 409 to the stock message, but only after the
      known codes have had their chance. */
   if (response.status === HTTP_CONFLICT_STATUS) {
      return checkoutT(ERR_INSUFFICIENT_STOCK)
   }

   return code || checkoutT(ERR_ORDER_SUBMIT_FAILED)
}

const money = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
const toman = (value: number) =>
   commonStaticT(TOMAN, { amount: money.format(Math.round(value)) })

/* A method the shopper cannot use costs nothing; a free-above method is free
   once the discounted subtotal clears its threshold. */
function shippingFee(
   method: ShippingMethod | undefined,
   afterDiscount: number
) {
   if (!method?.available) return 0
   if (method.type === FREE) return 0
   if (method.type === FREE_ABOVE) {
      const threshold = method.freeAbove ?? Infinity
      return afterDiscount >= threshold ? 0 : method.amount
   }
   return method.amount
}

function isShippingMethod(value: unknown): value is ShippingMethod {
   if (typeof value !== 'object' || value === null) return false
   const candidate = value as Partial<ShippingMethod>
   return (
      typeof candidate.id === 'string' &&
      typeof candidate.available === 'boolean'
   )
}

function methodNote(method: ShippingMethod) {
   if (!method.available) {
      if (method.unavailableReason === CARRIER_CITY_CODE_MISSING_2)
         return runtimeT('messageLine157')
      return method.unavailableReason === CITY_NOT_SUPPORTED_2
         ? checkoutT(NOTE_CITY_UNSUPPORTED)
         : checkoutT(NOTE_CARRIER_OFFLINE)
   }
   if (method.type === 'Postpaid') return checkoutT('postpaidNote')
   if (method.type === FREE) return checkoutT(FREE_2)
   if (method.type === FREE_ABOVE) {
      return checkoutT(NOTE_FREE_ABOVE, {
         threshold: money.format(method.freeAbove ?? 0),
         amount: toman(method.amount),
      })
   }
   return toman(method.amount)
}

type ShippingSectionState = 'loading' | 'failed' | 'none' | 'blocked' | 'list'

function shippingSectionState(
   loading: boolean,
   failed: boolean,
   methods: ShippingMethod[]
): ShippingSectionState {
   if (loading) return LOADING
   if (failed) return FAILED
   if (methods.length === 0) return NONE
   if (methods.some((method) => method.available)) return LIST
   return BLOCKED
}

function subscribeToLocation(onChange: () => void) {
   globalThis.addEventListener(POPSTATE, onChange)
   return () => {
      globalThis.removeEventListener(POPSTATE, onChange)
   }
}

function readLocationSearch() {
   return globalThis.location.search
}

function noLocationSearch() {
   return ''
}

/* The payment outcome arrives in the URL. It is derived during render rather
   than written into state from an effect, so the notice appears on first
   client render after hydration without cascading state updates. */
function paymentNoticeFor(search: string): { error: string; pending: boolean } {
   const params = new URLSearchParams(search)
   const paymentResult = params.get(PAYMENT)

   if (paymentResult === SUCCESS) {
      return {
         error: params.get(ORDER_ID) ? '' : checkoutT(NOTICE_MISSING_ORDER_ID),
         pending: false,
      }
   }
   if (paymentResult === FAILED) {
      return {
         error: checkoutT(NOTICE_PAYMENT_FAILED),
         pending: false,
      }
   }
   if (paymentResult === PENDING) {
      return {
         error: checkoutT(NOTICE_PAYMENT_PENDING),
         pending: true,
      }
   }
   return { error: '', pending: false }
}

function submitLabel(
   submitting: boolean,
   paymentPending: boolean,
   cod: boolean
) {
   if (paymentPending) return checkoutT(SUBMIT_PENDING)
   if (submitting)
      return checkoutT(cod ? 'submitCodSubmitting' : SUBMIT_REDIRECTING)
   return checkoutT(cod ? 'submitCod' : SUBMIT_PAY)
}

function isPaymentMethodOffer(value: unknown): value is PaymentMethodOffer {
   if (typeof value !== 'object' || value === null) return false
   const kind = (value as Partial<PaymentMethodOffer>).kind
   return [COD, GATEWAY, NONE_KIND].includes(kind as never)
}

function isPaymentResponseUsable(response: Response, body: { code?: string }) {
   return response.ok || body.code === REQUEST_ALREADY_SENT
}

function paymentErrorMessage(code: unknown) {
   if (code === TABAPAY_AMOUNT_OUT_OF_RANGE_2)
      return checkoutT(ERR_AMOUNT_RANGE)
   if (code === TABAPAY_NOT_CONFIGURED_2) {
      return checkoutT(ERR_GATEWAY_NOT_CONFIGURED)
   }
   return checkoutT(ERR_GATEWAY_CONNECT_FAILED)
}

interface PlacedOrder {
   id: string
   number?: number
   paymentMethodName?: string | null
   /** Set when this submission replayed an earlier gateway order. */
   duplicateMessage?: string
}

/** The order a submission produced, fresh or replayed by the receipt. */
async function placedOrderFrom(response: Response): Promise<PlacedOrder> {
   if (response.ok) return response.json()
   const duplicate = (await response
      .clone()
      .json()
      .catch(() => ({}))) as {
      code?: string
      message?: string
      result?: {
         orderId?: string
         orderNumber?: number
         paymentMethodName?: string
      }
   }
   if (duplicate.code !== REQUEST_ALREADY_SENT || !duplicate.result?.orderId)
      throw new Error(await orderErrorMessage(response))
   return {
      id: duplicate.result.orderId,
      number: duplicate.result.orderNumber,
      paymentMethodName: duplicate.result.paymentMethodName,
      duplicateMessage: duplicate.message ?? '',
   }
}

function PaymentMethodSection({
   paymentMethod,
}: Readonly<{ paymentMethod: PaymentMethodOffer | null }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.checkout)
   const cod = paymentMethod?.kind === COD
   return (
      <Card>
         <CardHeader>
            <h2 className="font-bold">{t('paymentMethodTitle')}</h2>
         </CardHeader>
         <CardContent className="space-y-3">
            {paymentMethod === null && (
               <p className="text-sm text-muted-foreground">
                  {t('checkingPayment')}
               </p>
            )}
            {paymentMethod?.kind === NONE_KIND && (
               <p role="alert" className="text-sm text-destructive">
                  {t('noPaymentMethod')}
               </p>
            )}
            {(cod || paymentMethod?.kind === GATEWAY) && (
               <label
                  aria-label={cod ? t('codTitle') : t('gatewayTitle')}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"
               >
                  <ControlInput
                     type="radio"
                     name="payment-method"
                     value={paymentMethod?.id ?? GATEWAY}
                     checked
                     readOnly
                     className="mt-1"
                  />
                  <span className="min-w-0 flex-1 space-y-1 text-sm">
                     <span className="block font-semibold">
                        {cod ? t('codTitle') : t('gatewayTitle')}
                     </span>
                     <span className="block text-muted-foreground">
                        {cod ? t('codNote') : t('gatewayNote')}
                     </span>
                  </span>
               </label>
            )}
         </CardContent>
      </Card>
   )
}

/** Loading / signed-out / confirmed / empty-cart screens, or null to render
 * the checkout form itself. */
function CheckoutGate({
   loading,
   signedOut,
   success,
   codSuccess,
   emptyCart,
}: Readonly<{
   loading: boolean
   signedOut: boolean
   success: string
   codSuccess: boolean
   emptyCart: boolean
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.checkout)
   if (loading) {
      return (
         <div
            className="container mx-auto p-6 text-center"
            dir="rtl"
            role="status"
            aria-busy="true"
         >
            {t('loadingCheckout')}
         </div>
      )
   }
   if (signedOut) {
      return (
         <div className="container mx-auto max-w-2xl p-6" dir="rtl">
            <Card>
               <CardContent className="space-y-4 p-6 text-center">
                  <h1 className="text-xl font-bold">{t('loginPrompt')}</h1>
                  <Button className="w-full" asChild>
                     <Link href="/login?next=%2Fcheckout">
                        {t('loginButton')}
                     </Link>
                  </Button>
               </CardContent>
            </Card>
         </div>
      )
   }
   if (success) {
      return (
         <div className="container mx-auto max-w-2xl p-6" dir="rtl">
            <Card>
               <CardContent className="space-y-4 p-6 text-center">
                  <h1 className="text-2xl font-bold text-primary">
                     {codSuccess
                        ? t('codSuccessHeading')
                        : t('paymentConfirmedHeading')}
                  </h1>
                  <p>{success}</p>
                  <p className="text-sm text-muted-foreground">
                     {codSuccess
                        ? t('codSuccessDesc')
                        : t('paymentConfirmedDesc')}
                  </p>
                  <Button className="w-full" asChild>
                     <Link href="/">{t('backToShop')}</Link>
                  </Button>
               </CardContent>
            </Card>
         </div>
      )
   }
   if (emptyCart) {
      return (
         <div className="container mx-auto max-w-2xl p-6" dir="rtl">
            <Card>
               <CardContent className="space-y-4 p-6 text-center">
                  <h1 className="text-xl font-bold">{t('emptyCartHeading')}</h1>
                  <Button asChild>
                     <Link href="/products">{t('browseProducts')}</Link>
                  </Button>
               </CardContent>
            </Card>
         </div>
      )
   }
   return null
}

export default function CheckoutPage() {
   return (
      <UserContextProvider>
         <CartContextProvider>
            <CheckoutContent />
         </CartContextProvider>
      </UserContextProvider>
   )
}

function CheckoutContent() {
   const t = useTranslations(MESSAGE_NAMESPACE.checkout)
   const { user, loading: userLoading } = useUserContext()
   const { cart, loading: cartLoading, dispatchCart } = useCartContext()
   const [addresses, setAddresses] = useState<Address[]>([])
   const [selectedAddress, setSelectedAddress] = useState('')
   const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([])
   const [selectedShippingMethod, setSelectedShippingMethod] = useState('')
   const [paymentMethod, setPaymentMethod] =
      useState<PaymentMethodOffer | null>(null)
   const [codSuccess, setCodSuccess] = useState(false)
   const [shippingLoading, setShippingLoading] = useState(true)
   const [shippingLoadFailed, setShippingLoadFailed] = useState(false)
   const [storeSettings, setStoreSettings] = useState<StoreSettings>({
      taxEnabled: true,
      taxRate: DEFAULT_TAX_RATE,
      taxLabel: t('defaultTaxLabel'),
   })
   const [discountCode, setDiscountCode] = useState('')
   const [loadingAddresses, setLoadingAddresses] = useState(true)
   const [addressLoadError, setAddressLoadError] = useState('')
   const [addressLoadAttempt, setAddressLoadAttempt] = useState(0)
   const [savingAddress, setSavingAddress] = useState(false)
   const [submitting, setSubmitting] = useState(false)
   // Keep one key for this checkout view so retries after an uncertain response
   // resolve to the same server-side order rather than reserving stock twice.
   const orderRequestKey = useRef<string | null>(null)
   const orderRequestChoices = useRef<string | null>(null)
   const orderSubmissionInFlight = useRef(false)
   const locationSearch = useSyncExternalStore(
      subscribeToLocation,
      readLocationSearch,
      noLocationSearch
   )
   const paymentNotice = useMemo(
      () => paymentNoticeFor(locationSearch),
      [locationSearch]
   )
   const [submittedPending, setPaymentPending] = useState(false)
   const paymentPending = submittedPending || paymentNotice.pending
   /* null means "no message set by the user yet", so the URL notice shows.
      Any string (including '') set by a handler takes precedence. */
   const [error, setError] = useState<string | null>(null)
   const visibleError = error ?? paymentNotice.error
   const [success, setSuccess] = useState('')
   const [showAddressForm, setShowAddressForm] = useState(false)
   const [form, setForm] = useState({
      city: '',
      cityId: '',
      provinceId: '',
      address: '',
      phone: '',
      postalCode: '',
   })

   useEffect(() => {
      const params = new URLSearchParams(globalThis.location.search)
      const paymentResult = params.get(PAYMENT)

      if (paymentResult === SUCCESS) {
         const orderId = params.get(ORDER_ID)
         if (!orderId) return

         let cancelled = false
         fetch(API_ORDERS, { cache: FETCH_CACHE_NO_STORE })
            .then(async (response) => {
               if (!response.ok) throw new Error(t('errFetchOrderStatus'))
               return response.json()
            })
            .then(
               (orders: { id: string; number: number; isPaid: boolean }[]) => {
                  const confirmedOrder = orders.find(
                     (order) => order.id === orderId
                  )
                  if (!confirmedOrder?.isPaid) {
                     throw new Error(t('errOrderNotPaidYet'))
                  }
                  if (!cancelled) {
                     setSuccess(
                        t('successOrderConfirmed', {
                           number: money.format(confirmedOrder.number),
                        })
                     )
                  }
               }
            )
            .catch((error_: unknown) => {
               if (!cancelled) {
                  setError(
                     error_ instanceof Error
                        ? error_.message
                        : t('errVerifyPayment')
                  )
               }
            })

         return () => {
            cancelled = true
         }
      }
   }, [t])

   useEffect(() => {
      if (!user) return

      let cancelled = false
      fetch(API_ADDRESSES, { cache: FETCH_CACHE_NO_STORE })
         .then(async (response) => {
            if (!response.ok) throw new Error(t('errFetchAddresses'))
            return response.json()
         })
         .then((items: Address[]) => {
            if (cancelled) return
            setAddresses(items)
            if (items.length > 0) setSelectedAddress(items[0].id)
         })
         .catch((error_: unknown) => {
            if (!cancelled)
               setAddressLoadError(
                  error_ instanceof Error
                     ? error_.message
                     : t('errFetchAddressesFallback')
               )
         })
         .finally(() => {
            if (!cancelled) setLoadingAddresses(false)
         })

      return () => {
         cancelled = true
      }
   }, [user, t, addressLoadAttempt])

   useEffect(() => {
      const address = addresses.find((item) => item.id === selectedAddress)
      if (!user) {
         // eslint-disable-next-line react-hooks/set-state-in-effect -- reset loading when signed out
         setShippingLoading(false)
         return
      }
      /* No destination yet (addresses still loading, or none saved): shipping
         is unknown, not «none» — keep the loading state instead of flashing
         «هیچ روش ارسالی فعال نیست» for one paint. */
      if (!address) return

      let cancelled = false
      setShippingLoading(true)
      setShippingLoadFailed(false)

      const formatApiShippingMethodsCityLine457 = () => {
         const formatted =
            `/api/shipping-methods?city=${encodeURIComponent(address.city)}&cityId=${encodeURIComponent(address.cityId ?? '')}&provinceId=${encodeURIComponent(address.provinceId ?? '')}` as const
         return formatted
      }
      Promise.all([
         fetch(formatApiShippingMethodsCityLine457(), {
            cache: FETCH_CACHE_NO_STORE,
         }),
         fetch(API_STORE_SETTINGS, { cache: FETCH_CACHE_NO_STORE }),
      ])
         .then(async ([shippingResponse, settingsResponse]) => {
            if (!shippingResponse.ok || !settingsResponse.ok) {
               throw new Error(t('errFetchShippingSettings'))
            }
            const [rawMethods, settings] = await Promise.all([
               shippingResponse.json() as Promise<unknown>,
               settingsResponse.json() as Promise<StoreSettings>,
            ])
            if (cancelled) return
            const methods = Array.isArray(rawMethods)
               ? rawMethods.filter(isShippingMethod)
               : []
            setShippingMethods(methods)
            setSelectedShippingMethod((current) =>
               methods.some(
                  (method) => method.id === current && method.available
               )
                  ? current
                  : (methods.find((method) => method.available)?.id ?? '')
            )
            /* Older settings payloads carry no offer; the gateway flow is
               what they meant. */
            setPaymentMethod(
               isPaymentMethodOffer(settings.paymentMethod)
                  ? settings.paymentMethod
                  : { kind: GATEWAY, id: null, title: null, description: null }
            )
            setStoreSettings({
               taxEnabled:
                  typeof settings.taxEnabled === 'boolean'
                     ? settings.taxEnabled
                     : true,
               taxRate:
                  typeof settings.taxRate === 'number'
                     ? settings.taxRate
                     : DEFAULT_TAX_RATE,
               taxLabel:
                  typeof settings.taxLabel === 'string'
                     ? settings.taxLabel
                     : t('defaultTaxLabel'),
            })
         })
         .catch((error_: unknown) => {
            if (!cancelled) {
               setShippingLoadFailed(true)
               setError(
                  error_ instanceof Error
                     ? error_.message
                     : t('errFetchCheckoutSettings')
               )
            }
         })
         .finally(() => {
            if (!cancelled) setShippingLoading(false)
         })

      return () => {
         cancelled = true
      }
   }, [user, addresses, selectedAddress, t])

   /* Until addresses arrive (and one is selected) shipping is unknown, not
      «none»: first paint used to flash «هیچ روش ارسالی فعال نیست». */
   const sectionState = shippingSectionState(
      shippingLoading ||
         loadingAddresses ||
         (addresses.length > 0 && !selectedAddress),
      shippingLoadFailed,
      shippingMethods
   )

   const totals = useMemo(() => {
      /* The cart API sends plain numbers; the context type is loose. Unit
         prices are variant-aware: a variant override inherits the product
         value when null, exactly like the order the server will charge. */
      const items = (cart?.items ?? []) as readonly CartLine[]
      const subtotal = items.reduce(
         (sum, item) => sum + item.count * lineUnitSale(item).price,
         0
      )
      const productDiscount = items.reduce(
         (sum, item) => sum + item.count * lineUnitSale(item).discount,
         0
      )
      const afterDiscount = Math.max(0, subtotal - productDiscount)
      const method = shippingMethods.find(
         (item) => item.id === selectedShippingMethod
      )
      const shipping = shippingFee(method, afterDiscount)
      /* The same integer-Toman rounding the server applies, so the estimate on
         screen cannot differ from the amount the order is charged by a Toman. */
      const tax = storeSettings.taxEnabled
         ? roundToman(afterDiscount * storeSettings.taxRate)
         : 0
      return {
         subtotal,
         productDiscount,
         shipping: roundToman(shipping),
         tax,
         payable: roundToman(afterDiscount + tax + shipping),
      }
   }, [cart, shippingMethods, selectedShippingMethod, storeSettings])

   async function saveAddress(event: SubmitEvent) {
      event.preventDefault()

      /* Persian digits and a +98 prefix are accepted on screen and normalized
         here; the server repeats the check because a body is never trusted. */
      const payload = {
         city: normalizePersianText(form.city),
         cityId: form.cityId,
         provinceId: form.provinceId,
         address: normalizePersianText(form.address),
         phone: normalizeIranianMobile(form.phone),
         postalCode: normalizeIranianPostalCode(form.postalCode),
      }

      if (payload.phone === '' || payload.postalCode === '') {
         setError(
            payload.phone === ''
               ? t('errInvalidMobile')
               : t('errInvalidPostalCode')
         )
         return
      }

      setSavingAddress(true)
      setError('')

      try {
         const response = await fetch(API_ADDRESSES, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify(payload),
         })
         if (!response.ok) throw new Error(t('errSaveAddress'))
         const address = (await response.json()) as Address
         setAddresses((current) => [...current, address])
         setSelectedAddress(address.id)
         setShowAddressForm(false)
         setForm({
            city: '',
            cityId: '',
            provinceId: '',
            address: '',
            phone: '',
            postalCode: '',
         })
      } catch (error_: unknown) {
         setError(
            error_ instanceof Error
               ? error_.message
               : t('errSaveAddressFallback')
         )
      } finally {
         setSavingAddress(false)
      }
   }

   async function submitOrder() {
      if (orderSubmissionInFlight.current) return
      /* The trigger button is already disabled without a selection; this guard
         only protects a programmatic call. */
      /* v8 ignore next 3 */
      if (!selectedAddress) {
         setError(t('errSelectAddressFirst'))
         return
      }

      orderSubmissionInFlight.current = true
      setSubmitting(true)
      setError('')
      setSuccess('')

      try {
         // A changed address, shipping choice or coupon is a new operation.
         // Retries of identical choices retain the same key after network or
         // gateway failures, even if the cart changes on the server.
         const choices = JSON.stringify([
            selectedAddress,
            selectedShippingMethod || null,
            discountCode.trim(),
            paymentMethod?.id ?? null,
         ])
         if (
            !orderRequestKey.current ||
            orderRequestChoices.current !== choices
         ) {
            orderRequestKey.current = globalThis.crypto.randomUUID()
            orderRequestChoices.current = choices
         }
         const response = await fetch(API_ORDERS, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               addressId: selectedAddress,
               idempotencyKey: orderRequestKey.current,
               shippingMethodId: selectedShippingMethod || undefined,
               paymentMethodId: paymentMethod?.id ?? undefined,
               discountCode: discountCode.trim() || undefined,
            }),
         })
         const order = await placedOrderFrom(response)
         /* A duplicate gateway order still needs its payment step; a
            duplicate COD order is already confirmed, so no error. */
         if (
            order.duplicateMessage !== undefined &&
            order.paymentMethodName !== DEFAULT_COD_PAYMENT_TITLE
         )
            setError(order.duplicateMessage || t('errOrderKeyConflict'))
         /* پرداخت در محل: the order is confirmed and the cart cleared on
            the server — there is no gateway to redirect to. */
         if (order.paymentMethodName === DEFAULT_COD_PAYMENT_TITLE) {
            dispatchCart({ items: [] })
            setCodSuccess(true)
            setSuccess(
               t('codSuccess', {
                  number: money.format(order.number ?? 0),
               })
            )
            return
         }
         const paymentResponse = await fetch(API_PAYMENTS_TABAPAY, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ orderId: order.id }),
         })
         const paymentBody = await paymentResponse.json().catch(() => ({}))
         if (paymentResponse.status === IF_PAYMENT_RESPONSE_STATU_202) {
            setPaymentPending(true)
            setError(t('errPaymentCreateUncertain'))
            return
         }
         if (!isPaymentResponseUsable(paymentResponse, paymentBody)) {
            throw new Error(paymentErrorMessage(paymentBody.message))
         }
         if (paymentBody.code === REQUEST_ALREADY_SENT)
            setError(paymentBody.message ?? t('errOrderKeyConflict'))
         /* The body was already consumed for the 202 check above; reading it a
            second time throws and would abort the redirect entirely. */
         const { paymentUrl } =
            paymentBody.code === REQUEST_ALREADY_SENT
               ? (paymentBody.result ?? {})
               : paymentBody
         if (typeof paymentUrl !== 'string')
            throw new Error(t('errInvalidPaymentUrl'))
         redirectToPayment(paymentUrl)
      } catch (error_: unknown) {
         setError(
            error_ instanceof Error ? error_.message : t('errSubmitFallback')
         )
      } finally {
         orderSubmissionInFlight.current = false
         setSubmitting(false)
      }
   }

   const gate = (
      <CheckoutGate
         loading={
            userLoading || cartLoading || (user ? loadingAddresses : false)
         }
         signedOut={!user}
         success={success}
         codSuccess={codSuccess}
         emptyCart={!cart?.items?.length}
      />
   )
   if (
      userLoading ||
      cartLoading ||
      (user && loadingAddresses) ||
      !user ||
      success ||
      !cart?.items?.length
   )
      return gate

   return (
      <div className="container mx-auto max-w-5xl space-y-5 p-4 py-8" dir="rtl">
         <header className="space-y-1">
            <h1 className="text-2xl font-bold">{t('heading')}</h1>
            <p className="text-sm text-muted-foreground">{t('subheading')}</p>
         </header>

         {visibleError && (
            <div
               role="alert"
               className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
            >
               {visibleError}
            </div>
         )}

         <div className="grid gap-5 md:grid-cols-3">
            <div className="space-y-5 md:col-span-2">
               <Card>
                  <CardHeader>
                     <h2 className="font-bold">{t('shippingAddressTitle')}</h2>
                  </CardHeader>
                  <CardContent className="space-y-4">
                     {addressLoadError ? (
                        <div className="space-y-3">
                           <p role="alert" className="text-sm text-destructive">
                              {addressLoadError}
                           </p>
                           <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                 setAddressLoadError('')
                                 setLoadingAddresses(true)
                                 setAddressLoadAttempt((attempt) => attempt + 1)
                              }}
                           >
                              {t('retryAddresses')}
                           </Button>
                        </div>
                     ) : null}
                     {!addressLoadError &&
                        (addresses.length > 0 ? (
                           <div className="space-y-3">
                              {addresses.map((address) => {
                                 const formatAddressCityAddressAddressLine782 =
                                    () => {
                                       const formatted =
                                          `${address.city} ${address.address}` as const
                                       return formatted
                                    }
                                 return (
                                    <label
                                       key={address.id}
                                       aria-label={formatAddressCityAddressAddressLine782()}
                                       className="flex cursor-pointer gap-3 rounded-lg border p-3"
                                    >
                                       <ControlInput
                                          type="radio"
                                          name="shipping-address"
                                          value={address.id}
                                          checked={
                                             selectedAddress === address.id
                                          }
                                          onChange={() => {
                                             setSelectedAddress(address.id)
                                          }}
                                          className="mt-1"
                                       />
                                       <span className="space-y-1 text-sm">
                                          <span className="block font-semibold">
                                             {address.city}
                                          </span>
                                          <span className="block">
                                             {address.address}
                                          </span>
                                          <span className="block text-muted-foreground">
                                             {t('postalAndPhone', {
                                                postalCode: address.postalCode,
                                                phone: address.phone,
                                             })}
                                          </span>
                                       </span>
                                    </label>
                                 )
                              })}
                           </div>
                        ) : (
                           <p className="text-sm text-muted-foreground">
                              {t('noAddresses')}
                           </p>
                        ))}

                     <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                           setShowAddressForm((value) => !value)
                        }}
                     >
                        {showAddressForm
                           ? t('closeAddressForm')
                           : t('addNewAddress')}
                     </Button>

                     {showAddressForm && (
                        <form
                           onSubmit={(event) => {
                              void saveAddress(event)
                           }}
                           className="space-y-3 rounded-lg border p-4"
                        >
                           <div className="space-y-1">
                              <Label htmlFor="city">{t('cityLabel')}</Label>
                              <LocationPicker
                                 cityId={form.cityId}
                                 provinceId={form.provinceId}
                                 value={form.city}
                                 onChange={(city, cityId, provinceId) => {
                                    setForm({
                                       ...form,
                                       city,
                                       cityId,
                                       provinceId,
                                    })
                                 }}
                              />
                           </div>
                           <div className="space-y-1">
                              <Label htmlFor="address">
                                 {t('fullAddressLabel')}
                              </Label>
                              <Textarea
                                 id="address"
                                 required
                                 value={form.address}
                                 onChange={(event) => {
                                    setForm({
                                       ...form,
                                       address: event.target.value,
                                    })
                                 }}
                              />
                           </div>
                           <div className="grid gap-3 sm:grid-cols-2">
                              <div className="space-y-1">
                                 <Label htmlFor="phone">
                                    {t('phoneLabel')}
                                 </Label>
                                 <Input
                                    id="phone"
                                    required
                                    inputMode="tel"
                                    value={form.phone}
                                    onChange={(event) => {
                                       setForm({
                                          ...form,
                                          phone: event.target.value,
                                       })
                                    }}
                                 />
                              </div>
                              <div className="space-y-1">
                                 <Label htmlFor="postalCode">
                                    {t('postalCodeLabel')}
                                 </Label>
                                 <Input
                                    id="postalCode"
                                    required
                                    inputMode="numeric"
                                    value={form.postalCode}
                                    onChange={(event) => {
                                       setForm({
                                          ...form,
                                          postalCode: event.target.value,
                                       })
                                    }}
                                 />
                              </div>
                           </div>
                           <Button type="submit" disabled={savingAddress}>
                              {savingAddress ? t('saving') : t('saveAddress')}
                           </Button>
                        </form>
                     )}
                  </CardContent>
               </Card>

               <Card>
                  <CardHeader>
                     <h2 className="font-bold">{t('shippingMethodTitle')}</h2>
                  </CardHeader>
                  <CardContent className="space-y-3">
                     {sectionState === LOADING && (
                        <p className="text-sm text-muted-foreground">
                           {t('checkingShipping')}
                        </p>
                     )}
                     {sectionState === FAILED && (
                        <p role="alert" className="text-sm text-destructive">
                           {t('shippingUnavailableAlert')}
                        </p>
                     )}
                     {sectionState === NONE && (
                        <p className="text-sm text-muted-foreground">
                           {t('noShippingDefined')}
                        </p>
                     )}
                     {(sectionState === LIST || sectionState === BLOCKED) &&
                        shippingMethods.map((method) => {
                           return (
                              <label
                                 key={method.id}
                                 className={cn(
                                    'flex items-start gap-3 rounded-lg border p-3',
                                    method.available
                                       ? 'cursor-pointer'
                                       : 'opacity-50'
                                 )}
                              >
                                 <ControlInput
                                    type="radio"
                                    name="shipping-method"
                                    value={method.id}
                                    checked={
                                       selectedShippingMethod === method.id
                                    }
                                    disabled={!method.available}
                                    onChange={() => {
                                       setSelectedShippingMethod(method.id)
                                    }}
                                    className="mt-1"
                                 />
                                 <span className="min-w-0 flex-1 space-y-1 text-sm">
                                    <span className="block font-semibold">
                                       {method.title}
                                    </span>
                                    {method.description && (
                                       <span className="block text-muted-foreground">
                                          {method.description}
                                       </span>
                                    )}
                                    {methodNote(method) ===
                                    method.description ? null : (
                                       <span className="block text-muted-foreground">
                                          {methodNote(method)}
                                       </span>
                                    )}
                                 </span>
                              </label>
                           )
                        })}
                     {sectionState === BLOCKED && (
                        <p className="text-sm text-muted-foreground">
                           {t('noShippingForCity')}
                        </p>
                     )}
                  </CardContent>
               </Card>

               <PaymentMethodSection paymentMethod={paymentMethod} />
            </div>

            <Card className="md:col-span-1">
               <CardHeader>
                  <h2 className="font-bold">{t('summaryTitle')}</h2>
               </CardHeader>
               <CardContent className="space-y-4">
                  <div className="space-y-3">
                     {(cart.items as readonly CartLine[]).map((item) => {
                        const formatItemProductIdItemVariantIdLine984 = () => {
                           const formatted =
                              `${item.productId}:${item.variantId ?? ''}` as const
                           return formatted
                        }
                        const formatItemProductTitleItemVariantTitleLine989 =
                           () => {
                              const formatted =
                                 `${item.product.title} — ${item.variant?.title ?? ''}` as const
                              return formatted
                           }
                        return (
                           <div
                              /* Two variants of one product are two summary
                               lines — key by product+variant. */
                              key={formatItemProductIdItemVariantIdLine984()}
                              className="flex justify-between gap-3 text-sm"
                           >
                              <span>
                                 {item.variant?.title
                                    ? formatItemProductTitleItemVariantTitleLine989()
                                    : item.product.title}{' '}
                                 {runtimeT('textLine929')}
                                 {money.format(item.count)}
                              </span>
                              <span className="whitespace-nowrap">
                                 {toman(item.count * lineUnitSale(item).price)}
                              </span>
                           </div>
                        )
                     })}
                  </div>
                  <div className="space-y-2 border-t pt-3 text-sm">
                     <div className="space-y-1">
                        <Label htmlFor="discountCode">
                           {t('discountCodeLabel')}
                        </Label>
                        <Input
                           id="discountCode"
                           value={discountCode}
                           onChange={(event) => {
                              setDiscountCode(event.target.value)
                           }}
                           placeholder={t('discountCodePlaceholder')}
                           autoComplete="off"
                        />
                        <p className="text-xs text-muted-foreground">
                           {t('discountCodeHint')}
                        </p>
                     </div>
                     <div className="flex justify-between">
                        <span>{t('itemsSubtotal')}</span>
                        <span>{toman(totals.subtotal)}</span>
                     </div>
                     <div className="flex justify-between">
                        <span>{t('productsDiscount')}</span>
                        <span>{toman(totals.productDiscount)}</span>
                     </div>
                     <div className="flex justify-between">
                        <span>{t('shippingCost')}</span>
                        <span>{toman(totals.shipping)}</span>
                     </div>
                     <div className="flex justify-between">
                        <span>
                           {storeSettings.taxEnabled
                              ? t('taxLabelWithPercent', {
                                   label: storeSettings.taxLabel,
                                   percent: money.format(
                                      taxRatePercent(storeSettings.taxRate)
                                   ),
                                })
                              : storeSettings.taxLabel}
                        </span>
                        <span>{toman(totals.tax)}</span>
                     </div>
                     <div className="flex justify-between font-bold">
                        <span>{t('approxTotal')}</span>
                        <span>{toman(totals.payable)}</span>
                     </div>
                     <p className="text-xs text-muted-foreground">
                        {t('serverRevalidationHint')}
                     </p>
                  </div>
                  <Button
                     className="w-full"
                     onClick={() => {
                        void submitOrder()
                     }}
                     disabled={
                        submitting ||
                        paymentPending ||
                        !selectedAddress ||
                        shippingLoading ||
                        shippingLoadFailed ||
                        paymentMethod === null ||
                        paymentMethod.kind === NONE_KIND ||
                        (shippingMethods.length > 0 && !selectedShippingMethod)
                     }
                  >
                     {submitLabel(
                        submitting,
                        paymentPending,
                        paymentMethod?.kind === COD
                     )}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                     {paymentMethod?.kind === COD
                        ? t('codHint')
                        : t('postPaymentHint')}
                  </p>
                  {/* The customer must be able to read the delivery and return
                      terms before paying, not only after an email arrives. */}
                  <p className="text-xs leading-6 text-muted-foreground">
                     {t.rich(POLICY_AGREEMENT, {
                        terms: (chunks) => (
                           <Link
                              className="text-primary hover:underline"
                              href="/terms"
                           >
                              {chunks}
                           </Link>
                        ),
                        returns: (chunks) => (
                           <Link
                              className="text-primary hover:underline"
                              href="/returns"
                           >
                              {chunks}
                           </Link>
                        ),
                        shipping: (chunks) => (
                           <Link
                              className="text-primary hover:underline"
                              href="/shipping"
                           >
                              {chunks}
                           </Link>
                        ),
                     })}
                  </p>
               </CardContent>
            </Card>
         </div>
      </div>
   )
}
