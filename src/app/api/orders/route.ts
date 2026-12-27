import { Prisma } from '@/generated/prisma/client'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { carrierCityCode } from '@/lib/carrier-city-code'
import { resolveLocation } from '@/lib/geography'
import {
   ORDER_ACTOR_LABELS,
   ORDER_EVENT_NOTES,
   recordOrderEvent,
} from '@/lib/order-events'
import {
   DEFAULT_COD_PAYMENT_ID,
   DEFAULT_COD_PAYMENT_TITLE,
} from '@/lib/payment-methods'
import { readDefaultCodState } from '@/lib/payments/default-cod'
import {
   DEFAULT_PENDING_ORDER_EXPIRY_MINUTES,
   PENDING_PAYMENT_REF_PREFIX,
} from '@/lib/payments/order-lifecycle'
import prisma from '@/lib/prisma'
import { resolveShippingCarrierProvider } from '@/lib/providers/shipping-carrier'
import {
   CHECKOUT_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import {
   DEFAULT_POSTPAID_SHIPPING_ID,
   DEFAULT_POSTPAID_SHIPPING_TITLE,
   type ShippingMethodQuoteInput,
   calculateDiscountedSubtotal,
   calculateOrderTotals,
   quoteShipping,
   quoteShippingWithCarrier,
} from '@/lib/shipping'
import { DEFAULT_TAX_RATE } from '@/lib/tax-rate'
import { rejectBannedUser } from '@/lib/user-guard'
import {
   isProductSellable,
   resolveVariantPriceDiscount,
   variantTitleOf,
} from '@/lib/variants'
import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'

const ONE_OR_MORE_PRODUCTS_NO_LONGER_HAVE_ENOUGH_STOCK =
   'One or more products no longer have enough stock' as const
const DISCOUNT_CODE_IS_INVALID_OR_EXPIRED =
   'Discount code is invalid or expired' as const
const DISCOUNT_CODE_ALREADY_USED_2 = 'DISCOUNT_CODE_ALREADY_USED' as const
const DISCOUNT_MIN_ORDER_NOT_MET_2 = 'DISCOUNT_MIN_ORDER_NOT_MET' as const
const SHIPPING_METHOD_REQUIRED_2 = 'SHIPPING_METHOD_REQUIRED' as const
const SHIPPING_METHOD_UNAVAILABLE_2 = 'SHIPPING_METHOD_UNAVAILABLE' as const
const SHIPPING_NOT_AVAILABLE_FOR_CITY_2 =
   'SHIPPING_NOT_AVAILABLE_FOR_CITY' as const
const PAYMENT_METHOD_UNAVAILABLE_2 = 'PAYMENT_METHOD_UNAVAILABLE' as const
const NO_PAYMENT_METHOD_AVAILABLE_2 = 'NO_PAYMENT_METHOD_AVAILABLE' as const
const PROCESSING = 'Processing' as const
const X_USER_ID = 'X-USER-ID' as const
const UNAUTHORIZED = 'Unauthorized' as const
const SORT_DESCENDING = 'desc' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const ORDERS_GET_2 = '[ORDERS_GET]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const INVALID_ORDER_REQUEST_2 = 'INVALID_ORDER_REQUEST' as const
const INVALID_DISCOUNT_CODE_2 = 'INVALID_DISCOUNT_CODE' as const
const INSUFFICIENT_STOCK_2 = 'INSUFFICIENT_STOCK' as const
const CARRIER_CALCULATED = 'CarrierCalculated' as const
const LIVE = 'Live' as const
const DEFAULT = 'default' as const
const PENDING_PAYMENT = 'PendingPayment' as const
const A_VALID_SHIPPING_ADDRESS_IS_REQUIRED =
   'A valid shipping address is required' as const
const SHIPPING_ADDRESS_NOT_FOUND = 'Shipping address not found' as const
const YOUR_CART_IS_EMPTY = 'Your cart is empty' as const
const ONE_OR_MORE_PRODUCTS_ARE_UNAVAILABLE_OR_HAVE_INSUFFICIENT_ =
   'One or more products are unavailable or have insufficient stock' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const ORDERS_POST_2 = '[ORDERS_POST]' as const
const ORDERS_POST_3 = 'orders-post' as const
const SHA256 = 'sha256' as const
const HEX = 'hex' as const
const IDEMPOTENCY_KEY_CONFLICT = 'IDEMPOTENCY_KEY_CONFLICT' as const
const TOO_MANY_PENDING_ORDERS_2 = 'TOO_MANY_PENDING_ORDERS' as const
const CHECKOUT_CART_CHANGED_2 = 'CHECKOUT_CART_CHANGED' as const
const CANCELLED = 'Cancelled' as const
const DENIED = 'Denied' as const

/**
 * Concurrent unpaid reservations one customer may hold. Each pending order
 * locks stock and a coupon use for up to the payment window, so without a
 * cap one account can fence off the catalogue (and every coupon) by
 * repeatedly checking out and never paying.
 */
export const MAX_PENDING_PAYMENT_ORDERS_PER_USER = 3

/** Terminal statuses whose idempotency key may be reused for a fresh order. */
const DEAD_ORDER_STATUSES = [CANCELLED, DENIED] as const

type Tx = Prisma.TransactionClient

interface OrderBody {
   addressId?: unknown
   discountCode?: unknown
   shippingMethodId?: unknown
   paymentMethodId?: unknown
   idempotencyKey?: unknown
}

interface Coupon {
   id: string
   percent: number
   maxDiscountAmount: number
}

interface CartLine {
   productId: string
   /** Set when the line sells a specific variant (variant products only). */
   variantId: string | null
   /** Display snapshot of the variant («مشکی / ۲۵۶GB»), for order history. */
   variantTitle: string | null
   count: number
   /** Effective sale values: variant overrides resolved against the product. */
   product: {
      price: number
      discount: number
      isAvailable: boolean
      stock: number
   }
}

/** Raw cart row as Prisma returns it (product + optional variant). */
interface RawCartRow {
   productId: string
   variantId: string | null
   count: number
   product: {
      price: number
      discount: number
      isAvailable: boolean
      stock: number
      /** Editorial lifecycle; only PUBLISHED may be bought. */
      status: string
      _count: { variants: number }
   }
   variant: {
      id: string
      productId: string
      price: number | null
      discount: number | null
      stock: number
      isAvailable: boolean
      optionValues: { optionValue: { value: string } }[]
   } | null
}

interface ResolvedShippingMethod {
   id: string
   title: string
   type: 'FlatRate' | 'Free' | 'FreeAbove' | 'CarrierCalculated'
   amount: number
   freeAbove: number | null
   allowedCities: string[]
   carrierId: string | null
   carrier: { title: string } | null
}

interface ResolvedShipping {
   shippingMethod: ResolvedShippingMethod | null
   shippingAmount: number
   /* Snapshot name for the synthetic پس‌کرایه default, which has no row. */
   shippingMethodName?: string
}

const IDEMPOTENCY_KEY_PATTERN = /^[a-zA-Z0-9_-]{16,128}$/

/** Orders that still count against a per-customer coupon limit. */
const COUPON_CONSUMING_STATUSES = [
   'PendingPayment',
   'Processing',
   'Shipped',
   'Delivered',
   'ReturnProcessing',
   'ReturnCompleted',
   'RefundProcessing',
   'RefundCompleted',
] as const

/* Errors thrown inside the order transaction map to a fixed client response. */
const orderErrorResponses = new Map<string, () => NextResponse>([
   [
      'INSUFFICIENT_STOCK',
      () =>
         new NextResponse(ONE_OR_MORE_PRODUCTS_NO_LONGER_HAVE_ENOUGH_STOCK, {
            status: 409,
         }),
   ],
   [
      'INVALID_DISCOUNT_CODE',
      () =>
         new NextResponse(DISCOUNT_CODE_IS_INVALID_OR_EXPIRED, {
            status: 400,
         }),
   ],
   [
      'DISCOUNT_CODE_ALREADY_USED',
      () =>
         NextResponse.json(
            { message: DISCOUNT_CODE_ALREADY_USED_2 },
            { status: 409 }
         ),
   ],
   [
      'DISCOUNT_MIN_ORDER_NOT_MET',
      () =>
         NextResponse.json(
            { message: DISCOUNT_MIN_ORDER_NOT_MET_2 },
            { status: 400 }
         ),
   ],
   [
      'SHIPPING_METHOD_REQUIRED',
      () =>
         NextResponse.json(
            { message: SHIPPING_METHOD_REQUIRED_2 },
            { status: 400 }
         ),
   ],
   [
      'SHIPPING_METHOD_UNAVAILABLE',
      () =>
         NextResponse.json(
            { message: SHIPPING_METHOD_UNAVAILABLE_2 },
            { status: 409 }
         ),
   ],
   [
      'SHIPPING_NOT_AVAILABLE_FOR_CITY',
      () =>
         NextResponse.json(
            { message: SHIPPING_NOT_AVAILABLE_FOR_CITY_2 },
            { status: 409 }
         ),
   ],
   [
      'PAYMENT_METHOD_UNAVAILABLE',
      () =>
         NextResponse.json(
            { message: PAYMENT_METHOD_UNAVAILABLE_2 },
            { status: 409 }
         ),
   ],
   [
      'TOO_MANY_PENDING_ORDERS',
      () =>
         NextResponse.json(
            { message: TOO_MANY_PENDING_ORDERS_2 },
            { status: 409 }
         ),
   ],
   [
      'CHECKOUT_CART_CHANGED',
      () =>
         NextResponse.json(
            { message: CHECKOUT_CART_CHANGED_2 },
            { status: 409 }
         ),
   ],
   [
      'NO_PAYMENT_METHOD_AVAILABLE',
      () =>
         NextResponse.json(
            { message: NO_PAYMENT_METHOD_AVAILABLE_2 },
            { status: 409 }
         ),
   ],
])

export async function GET(req: Request) {
   try {
      const userId = req.headers.get(X_USER_ID)
      if (!userId) return new NextResponse(UNAUTHORIZED, { status: 401 })

      const orders = await prisma.order.findMany({
         where: { userId },
         select: {
            id: true,
            number: true,
            createdAt: true,
            payable: true,
            isPaid: true,
         },
         orderBy: { createdAt: SORT_DESCENDING },
      })

      return NextResponse.json(orders, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(ORDERS_GET_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

function invalidOrderRequest() {
   return NextResponse.json(
      { message: INVALID_ORDER_REQUEST_2 },
      { status: 400 }
   )
}

async function readOrderBody(req: Request): Promise<OrderBody | null> {
   let body: unknown
   try {
      body = await req.json()
   } catch {
      return null
   }
   if (!body || typeof body !== 'object' || Array.isArray(body)) return null
   return body
}

function findOrderByIdempotencyKey(userId: string, idempotencyKey: string) {
   return prisma.order.findFirst({
      where: { userId, idempotencyKey },
   })
}

function isUnavailableCartLine(item: CartLine) {
   return (
      !Number.isInteger(item.count) ||
      item.count < 1 ||
      !item.product.isAvailable ||
      item.product.stock < item.count
   )
}

/**
 * Resolve a raw cart row into the checkout line shape: the variant's
 * price/discount override the product's, the variant's stock IS the stock,
 * and availability requires both sides to be on sale. Lines of variant
 * products without a variant (or with a forged/mismatched one) are dropped —
 * they cannot be sold. This is the single place where "variant vs product"
 * pricing is decided for orders; everything downstream reads the resolved
 * `product.price/discount/stock`.
 */
function normalizeCartRow(row: RawCartRow): CartLine | null {
   /* Archived/DRAFT products are not orderable even when `isAvailable` is
      still set, and merging the two flags here means every downstream check
      (stock, coupon, totals) is already looking at a sellable line. */
   if (!isProductSellable(row.product)) return null

   const hasVariants = row.product._count.variants > 0
   const variant = row.variant

   /* A variant product sells only through its own sellable variants: lines
      without one (or with a forged/mismatched variant) are dropped. A
      variant-less product ignores any leftover variant row — the
      product-level values still sell. */
   if (hasVariants) {
      /* Optional chaining doubles as the null check: a missing variant can
         never equal the product id. */
      if (variant?.productId !== row.productId) return null
      if (!variant.isAvailable) return null
   }
   const sellable = hasVariants ? variant : null

   /* Explicit variant price is final: product discount never stacks on
      it (see resolveVariantPriceDiscount). */
   const { price, discount } = sellable
      ? resolveVariantPriceDiscount(row.product, sellable)
      : {
           price: row.product.price,
           discount: Math.min(
              Math.max(0, row.product.discount),
              row.product.price
           ),
        }
   const stock = sellable ? sellable.stock : row.product.stock

   return {
      productId: row.productId,
      variantId: sellable?.id ?? null,
      /* The shared helper owns the «مشکی / ۲۵۶GB» format, so an order
         snapshot and the cart label can never drift apart. */
      variantTitle: variantTitleOf(
         variant?.optionValues.map((link) => link.optionValue)
      ),
      count: row.count,
      product: {
         price,
         discount,
         /* Already gated above; carrying the resolved values keeps
            `isUnavailableCartLine` truthful for the whole line. */
         isAvailable: true,
         stock,
      },
   }
}

/** The cart read checkout prices from — shared by the pre-transaction load
 * and the in-transaction recheck so both normalize identical rows. */
const checkoutCartInclude = {
   items: {
      include: {
         product: {
            select: {
               price: true,
               discount: true,
               isAvailable: true,
               stock: true,
               status: true,
               _count: { select: { variants: true } },
            },
         },
         variant: {
            include: {
               optionValues: {
                  include: { optionValue: { select: { value: true } } },
               },
            },
         },
      },
   },
} as const

function sellableCartLines(cart: { items: RawCartRow[] } | null): CartLine[] {
   const items: CartLine[] = []
   for (const row of cart?.items ?? []) {
      const line = normalizeCartRow(row)
      if (line) items.push(line)
   }
   return items
}

/**
 * Re-read the cart inside the order transaction and prove the snapshot the
 * customer confirmed is still the snapshot being charged. The pre-transaction
 * load races admin edits: a price/discount change, an archive/unpublish, an
 * availability flip or a stock drop between load and commit must abort the
 * checkout (409, retry sees fresh totals) instead of silently selling at the
 * stale price or selling a product that just left the catalogue. Returns the
 * fresh lines, which are what totals and order-item snapshots are built from.
 */
async function recheckCartInTransaction(
   tx: Tx,
   userId: string,
   expected: CartLine[]
): Promise<CartLine[]> {
   const cart = await tx.cart.findUnique({
      where: { userId },
      include: checkoutCartInclude,
   })
   const fresh = sellableCartLines(cart)
   const freshByKey = new Map(
      fresh.map((line) => [`${line.productId}:${line.variantId ?? ''}`, line])
   )
   const changed =
      fresh.length !== expected.length ||
      expected.some((line) => {
         const current = freshByKey.get(
            `${line.productId}:${line.variantId ?? ''}`
         )
         return (
            current?.count !== line.count ||
            current?.product.price !== line.product.price ||
            current?.product.discount !== line.product.discount ||
            isUnavailableCartLine(current)
         )
      })
   if (changed) throw new Error(CHECKOUT_CART_CHANGED_2)
   return fresh
}

/**
 * Cap concurrent unpaid reservations per customer, counted inside the order
 * transaction under a per-user advisory lock so parallel checkouts cannot
 * each observe "below cap" and all reserve. Orders already past the payment
 * window with no gateway token are excluded: the sweep is about to release
 * them, and counting them would trap the customer behind dead reservations
 * (their stock is still fenced by the conditional decrement itself, so
 * excluding them cannot oversell). A token-holding order still counts —
 * that money may yet capture.
 */
async function enforcePendingOrderCap(tx: Tx, userId: string, now: Date) {
   const capLockKey = `checkout-pending:${userId}`
   const capLockSql = Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${capLockKey}))`
   await tx.$executeRaw(capLockSql)
   const cutoff = new Date(
      now.getTime() - DEFAULT_PENDING_ORDER_EXPIRY_MINUTES * 60_000
   )
   const pending = await tx.order.findMany({
      where: {
         userId,
         status: PENDING_PAYMENT,
         OR: [
            { createdAt: { gt: cutoff } },
            {
               payments: {
                  some: {
                     status: PROCESSING,
                     NOT: {
                        refId: { startsWith: PENDING_PAYMENT_REF_PREFIX },
                     },
                  },
               },
            },
         ],
      },
      select: { id: true },
      take: MAX_PENDING_PAYMENT_ORDERS_PER_USER,
   })
   if (pending.length >= MAX_PENDING_PAYMENT_ORDERS_PER_USER)
      throw new Error(TOO_MANY_PENDING_ORDERS_2)
}

/* Coupon redemption counts as a stock decrement, so it is reserved inside the
   same transaction as the inventory it prices. */
async function reserveCoupon(
   tx: Tx,
   input: {
      discountCode: string
      userId: string
      now: Date
      /** Subtotal after product discounts, in Toman. */
      subtotalAfterProductDiscount: number
   }
): Promise<Coupon | null> {
   if (!input.discountCode) return null

   const coupon = await tx.discountCode.findFirst({
      where: {
         code: input.discountCode,
         stock: { gte: 1 },
         startDate: { lte: input.now },
         endDate: { gte: input.now },
      },
      select: {
         id: true,
         percent: true,
         maxDiscountAmount: true,
         minOrderAmount: true,
         maxUsesPerUser: true,
      },
   })
   if (!coupon) throw new Error(INVALID_DISCOUNT_CODE_2)

   /* A coupon with no floor could be redeemed against a near-empty cart, and
      one with no per-customer cap could be replayed until `stock` ran out. Both
      guards run inside the checkout transaction. The stock reservation must
      precede the per-user count so concurrent checkouts cannot both pass it. */
   if (input.subtotalAfterProductDiscount < coupon.minOrderAmount) {
      throw new Error(DISCOUNT_MIN_ORDER_NOT_MET_2)
   }

   // Acquire the coupon row lock BEFORE counting uses. Under READ COMMITTED,
   // a waiter then counts orders committed by the previous lock holder.
   // A cap failure rolls this reservation back with the checkout transaction.
   const reservedCoupon = await tx.discountCode.updateMany({
      where: {
         id: coupon.id,
         stock: { gte: 1 },
         startDate: { lte: input.now },
         endDate: { gte: input.now },
      },
      data: { stock: { decrement: 1 } },
   })
   if (reservedCoupon.count !== 1) throw new Error(INVALID_DISCOUNT_CODE_2)

   if (coupon.maxUsesPerUser > 0) {
      const used = await tx.order.count({
         where: {
            userId: input.userId,
            discountCodeId: coupon.id,
            status: { in: [...COUPON_CONSUMING_STATUSES] },
         },
      })
      if (used >= coupon.maxUsesPerUser) {
         throw new Error(DISCOUNT_CODE_ALREADY_USED_2)
      }
   }

   return coupon
}

async function reserveInventory(tx: Tx, items: CartLine[]) {
   for (const item of items) {
      if (item.variantId) {
         /* Variant products: the VARIANT stock is the single source of truth.
            The conditional decrement (stock >= count) is what makes two
            concurrent checkouts serialise on the same combination. */
         const updated = await tx.productVariant.updateMany({
            where: {
               id: item.variantId,
               productId: item.productId,
               isAvailable: true,
               stock: { gte: item.count },
            },
            data: { stock: { decrement: item.count } },
         })
         if (updated.count !== 1) throw new Error(INSUFFICIENT_STOCK_2)
         /* Keep the derived Product.stock mirror (sum of variant stock) in
            step; guarded so a drifted mirror never blocks a real sale. */
         await tx.product.updateMany({
            where: { id: item.productId, stock: { gte: item.count } },
            data: { stock: { decrement: item.count } },
         })
         continue
      }
      const updated = await tx.product.updateMany({
         where: {
            id: item.productId,
            isAvailable: true,
            stock: { gte: item.count },
         },
         data: { stock: { decrement: item.count } },
      })
      if (updated.count !== 1) throw new Error(INSUFFICIENT_STOCK_2)
   }
}

/* Distinguish "you forgot to pick one" from "we do not deliver to this city",
   which is a dead end the customer must be told about. */
async function shippingSelectionError(
   tx: Tx,
   city: string,
   cityId?: string,
   provinceId?: string
) {
   /* Carrier methods are excluded on purpose. This probe answers "did the shop
      have any deliverable option at all", and a carrier's deliverability is
      whatever its adapter says — an adapter call per city, inside a transaction,
      to choose between two error messages. A carrier-only shop therefore reads
      `SHIPPING_NOT_AVAILABLE_FOR_CITY`; the checkout already shows the real
      reason from `/api/shipping-methods`, which does call the adapters. */
   const candidates = await tx.shippingMethod.findMany({
      where: { isActive: true, type: { not: CARRIER_CALCULATED } },
      select: {
         type: true,
         amount: true,
         freeAbove: true,
         allowedCities: true,
         allowedCityIds: true,
         allowedProvinceIds: true,
      },
   })
   const deliverable = candidates.some(
      (candidate: ShippingMethodQuoteInput) =>
         quoteShipping({ ...candidate, cityId, provinceId }, city, 0).available
   )
   return new Error(
      deliverable
         ? SHIPPING_METHOD_REQUIRED_2
         : SHIPPING_NOT_AVAILABLE_FOR_CITY_2
   )
}

async function resolveShipping(
   tx: Tx,
   input: {
      activeMethodCount: number
      shippingMethodId: string | null
      city: string
      cityId?: string
      provinceId?: string
      items: CartLine[]
      coupon: Coupon | null
   }
): Promise<ResolvedShipping> {
   /* Default پس‌کرایه: only while no active method is defined and the admin
      has not disabled it. Shipping is paid on delivery, so 0 at checkout. */
   if (
      !input.shippingMethodId ||
      input.shippingMethodId === DEFAULT_POSTPAID_SHIPPING_ID
   ) {
      if (input.activeMethodCount === 0) {
         const store = await tx.storeSetting.findUnique({
            where: { id: DEFAULT },
            select: { defaultPostpaidShippingEnabled: true },
         })
         if (store?.defaultPostpaidShippingEnabled ?? true) {
            return {
               shippingMethod: null,
               shippingAmount: 0,
               shippingMethodName: DEFAULT_POSTPAID_SHIPPING_TITLE,
            }
         }
         throw new Error(SHIPPING_NOT_AVAILABLE_FOR_CITY_2)
      }
      if (input.shippingMethodId === DEFAULT_POSTPAID_SHIPPING_ID) {
         throw new Error(SHIPPING_METHOD_UNAVAILABLE_2)
      }
      throw await shippingSelectionError(
         tx,
         input.city,
         input.cityId,
         input.provinceId
      )
   }

   const shippingMethod = await tx.shippingMethod.findFirst({
      where: { id: input.shippingMethodId, isActive: true },
      include: {
         carrier: {
            select: { title: true, code: true, mode: true, settings: true },
         },
      },
   })
   if (!shippingMethod) throw new Error(SHIPPING_METHOD_UNAVAILABLE_2)

   const discountedSubtotal = calculateDiscountedSubtotal(
      input.items,
      input.coupon
   )
   /* `quoteShippingWithCarrier` prices hand-priced methods with the same tested
      arithmetic as before, and adds the one type that needs an adapter. The
      weight is a parameter of the request because a per-kilogram carrier cannot
      quote without it. */
   const quote = await quoteShippingWithCarrier(
      {
         ...shippingMethod,
         carrierCityCode:
            shippingMethod.carrier &&
            input.cityId &&
            shippingMethod.carrier.mode === LIVE
               ? await carrierCityCode(
                    shippingMethod.carrier.code,
                    input.cityId
                 )
               : null,
         cityId: input.cityId,
         provinceId: input.provinceId,
         carrier: shippingMethod.carrier
            ? {
                 code: shippingMethod.carrier.code,
                 provider: resolveShippingCarrierProvider(
                    shippingMethod.carrier.code,
                    shippingMethod.carrier.mode,
                    shippingMethod.carrier.settings
                 ),
              }
            : null,
      },
      input.city,
      discountedSubtotal.subtotalAfterDiscount
   )
   if (!quote.available) throw new Error(SHIPPING_METHOD_UNAVAILABLE_2)

   return { shippingMethod, shippingAmount: quote.amount }
}

interface ResolvedPayment {
   /** True for پرداخت در محل: confirmed now, paid on delivery. */
   cod: boolean
}

/**
 * Which payment method this order uses, decided inside the transaction so a
 * gateway activated (or the COD default disabled) mid-checkout cannot be
 * raced. Mirrors the پس‌کرایه shipping default: پرداخت در محل is offered
 * only while no usable gateway is active and the admin has not disabled
 * it; an explicit COD choice is rejected the moment a gateway exists, and
 * with neither available the order is rejected instead of sitting in
 * «در انتظار پرداخت» with nowhere to pay.
 */
async function resolvePayment(
   tx: Tx,
   paymentMethodId: string | null
): Promise<ResolvedPayment> {
   if (paymentMethodId !== null && paymentMethodId !== DEFAULT_COD_PAYMENT_ID)
      throw new Error(PAYMENT_METHOD_UNAVAILABLE_2)
   const cod = await readDefaultCodState(tx)
   if (paymentMethodId === DEFAULT_COD_PAYMENT_ID) {
      if (cod.offer.kind !== 'cod')
         throw new Error(PAYMENT_METHOD_UNAVAILABLE_2)
      return { cod: true }
   }
   if (cod.offer.kind === 'gateway') return { cod: false }
   if (cod.offer.kind === 'cod') return { cod: true }
   throw new Error(NO_PAYMENT_METHOD_AVAILABLE_2)
}

/**
 * A COD order is final the moment it is placed, so the bought lines leave
 * the cart in the same transaction — unlike a gateway order, whose cart is
 * kept until payment is verified. Decrement rather than delete, exactly as
 * `completePendingOrder` does, so units added after checkout started stay.
 */
async function clearBoughtCartLines(tx: Tx, userId: string, items: CartLine[]) {
   for (const item of items) {
      const cartLine = await tx.cartItem.findFirst({
         where: {
            cartId: userId,
            productId: item.productId,
            variantId: item.variantId ?? null,
         },
         select: { id: true, count: true },
      })
      if (!cartLine) continue
      await (cartLine.count > item.count
         ? tx.cartItem.update({
              where: { id: cartLine.id },
              data: { count: { decrement: item.count } },
           })
         : tx.cartItem.delete({ where: { id: cartLine.id } }))
   }
}

interface OrderInput {
   userId: string
   idempotencyKey: string
   requestHash: string
   addressId: string
   city: string
   discountCode: string
   shippingMethodId: string | null
   paymentMethodId: string | null
   items: CartLine[]
   now: Date
}

/* Inventory, coupon usage, shipping quote and order totals are committed atomically. */
async function createOrderInTransaction(tx: Tx, input: OrderInput) {
   /* Cap first, under the per-user lock, before anything is reserved; then
      prove the priced snapshot still holds inside this transaction. Every
      total/snapshot below is built from the rechecked lines, never from the
      pre-transaction load alone. */
   await enforcePendingOrderCap(tx, input.userId, input.now)
   const items = await recheckCartInTransaction(tx, input.userId, input.items)

   const deliveryAddress = await tx.address.findFirst({
      where: { id: input.addressId, userId: input.userId },
   })
   if (!deliveryAddress) throw new Error(SHIPPING_METHOD_UNAVAILABLE_2)
   const location = resolveLocation({
      city: deliveryAddress.city,
      cityId: deliveryAddress.cityId ?? undefined,
      provinceId: deliveryAddress.provinceId ?? undefined,
   })
   if (!location) throw new Error(SHIPPING_METHOD_UNAVAILABLE_2)
   const { address, postalCode, phone, country } = deliveryAddress
   const shippingAddressSnapshot = {
      ...location,
      address,
      postalCode,
      phone,
      country,
      capturedAt: input.now.toISOString(),
   }
   /* The coupon's own floor is checked against the same subtotal the shipping
      quote uses, so the cart it prices is the cart the customer saw. */
   const { subtotalAfterDiscount: subtotalAfterProductDiscount } =
      calculateDiscountedSubtotal(items, null)

   const coupon = await reserveCoupon(tx, {
      discountCode: input.discountCode,
      userId: input.userId,
      now: input.now,
      subtotalAfterProductDiscount,
   })
   await reserveInventory(tx, items)

   const activeMethodCount = await tx.shippingMethod.count({
      where: { isActive: true },
   })
   const { shippingMethod, shippingAmount, shippingMethodName } =
      await resolveShipping(tx, {
         activeMethodCount,
         shippingMethodId: input.shippingMethodId,
         city: location.city,
         cityId: location.cityId,
         provinceId: location.provinceId,
         items,
         coupon,
      })

   const payment = await resolvePayment(tx, input.paymentMethodId)

   const store = await tx.storeSetting.findUnique({
      where: { id: DEFAULT },
      select: { taxEnabled: true, taxRate: true },
   })
   const costs = calculateOrderTotals(
      items,
      coupon,
      {
         enabled: store?.taxEnabled ?? true,
         rate: store?.taxRate ?? DEFAULT_TAX_RATE,
      },
      shippingAmount
   )

   const order = await tx.order.create({
      data: {
         userId: input.userId,
         idempotencyKey: input.idempotencyKey,
         requestHash: input.requestHash,
         /* COD is confirmed at placement and paid on delivery: Processing
            (never PendingPayment, so the reconciliation sweep cannot
            release it) with isPaid left false until delivery. */
         status: payment.cod ? PROCESSING : PENDING_PAYMENT,
         paymentMethodName: payment.cod ? DEFAULT_COD_PAYMENT_TITLE : null,
         total: costs.total,
         tax: costs.tax,
         taxRateSnapshot: costs.taxRateSnapshot,
         payable: costs.payable,
         discount: costs.discount,
         shipping: costs.shipping,
         shippingMethodId: shippingMethod?.id,
         shippingMethodName: shippingMethodName ?? shippingMethod?.title,
         shippingCarrierId: shippingMethod?.carrierId,
         shippingCarrierName: shippingMethod?.carrier?.title,
         discountCodeId: coupon?.id,
         addressId: input.addressId,
         shippingAddressSnapshot,
         orderItems: {
            create: items.map((item) => ({
               count: item.count,
               price: item.product.price,
               discount: item.product.discount,
               productId: item.productId,
               /* Deliberately no FK on variantId: history snapshots survive
                  even when a variant is deleted later. */
               variantId: item.variantId,
               variantTitle: item.variantTitle,
            })),
         },
      },
   })
   await recordOrderEvent(tx, {
      orderId: order.id,
      orderNumber: order.number,
      customerId: input.userId,
      type: payment.cod ? 'cod_confirmed' : 'created',
      toStatus: order.status,
      actorId: input.userId,
      actorLabel: ORDER_ACTOR_LABELS.customer,
      note: payment.cod
         ? ORDER_EVENT_NOTES.cod
         : ORDER_EVENT_NOTES.awaitingPayment,
      dedupeKey: `created:${order.id}`,
   })
   if (payment.cod) await clearBoughtCartLines(tx, input.userId, items)
   return order
}

interface CheckoutRequest {
   addressId: string
   city: string
   discountCode: string
   shippingMethodId: string | null
   paymentMethodId: string | null
   items: CartLine[]
}

/* Validates everything the customer submitted before any inventory is touched. */
async function loadCheckoutRequest(
   userId: string,
   body: OrderBody
): Promise<CheckoutRequest | NextResponse> {
   const addressId = typeof body.addressId === 'string' ? body.addressId : null
   if (!addressId) {
      return new NextResponse(A_VALID_SHIPPING_ADDRESS_IS_REQUIRED, {
         status: 400,
      })
   }

   const address = await prisma.address.findFirst({
      where: { id: addressId, userId },
      select: { id: true, city: true },
   })
   if (!address)
      return new NextResponse(SHIPPING_ADDRESS_NOT_FOUND, { status: 404 })

   const cart = await prisma.cart.findUnique({
      where: { userId },
      include: checkoutCartInclude,
   })
   if (!cart?.items?.length) {
      return new NextResponse(YOUR_CART_IS_EMPTY, { status: 400 })
   }

   /* Variant rows that cannot be sold (forged variant, deleted variant, a
      variant product added without picking a variant) are dropped here; if
      that empties the sellable set the cart is treated as empty/changed. */
   const items = sellableCartLines(cart)
   if (items.length === 0) {
      return new NextResponse(
         ONE_OR_MORE_PRODUCTS_ARE_UNAVAILABLE_OR_HAVE_INSUFFICIENT_,
         { status: 409 }
      )
   }
   if (items.some((item) => isUnavailableCartLine(item))) {
      return new NextResponse(
         ONE_OR_MORE_PRODUCTS_ARE_UNAVAILABLE_OR_HAVE_INSUFFICIENT_,
         {
            status: 409,
         }
      )
   }

   return {
      addressId,
      city: address.city,
      discountCode:
         typeof body.discountCode === 'string' ? body.discountCode.trim() : '',
      shippingMethodId:
         typeof body.shippingMethodId === 'string'
            ? body.shippingMethodId
            : null,
      paymentMethodId:
         typeof body.paymentMethodId === 'string' ? body.paymentMethodId : null,
      items,
   }
}

function isUniqueViolation(error: unknown) {
   return (
      typeof error === 'object' &&
      error !== null &&
      CODE in error &&
      error.code === P2002_2
   )
}

function orderErrorResponse(error: unknown): NextResponse {
   if (error instanceof Error) {
      const respond = orderErrorResponses.get(error.message)
      if (respond) return respond()
   }
   console.error(ORDERS_POST_2, error)
   return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
}

function parseIdempotencyKey(body: OrderBody): string | null {
   return typeof body.idempotencyKey === 'string' &&
      IDEMPOTENCY_KEY_PATTERN.test(body.idempotencyKey)
      ? body.idempotencyKey
      : null
}

/** Only stable client-controlled checkout choices belong in this fingerprint.
 * The cart, stock, prices, address details and coupon eligibility are mutable
 * server state: re-reading them on retry would invalidate a committed order.
 * Canonicalize exactly as loadCheckoutRequest does, before any DB reads, so an
 * identical retry can be answered even after the cart/address has changed.
 */
function checkoutRequestHash(body: OrderBody): string | null {
   if (typeof body.addressId !== 'string' || !body.addressId) return null
   const canonical: unknown[] = [
      body.addressId,
      typeof body.discountCode === 'string' ? body.discountCode.trim() : '',
      typeof body.shippingMethodId === 'string' ? body.shippingMethodId : null,
   ]
   /* Appended only when sent, so a retry of a pre-COD checkout keeps the
      fingerprint its order was stored with. */
   if (typeof body.paymentMethodId === 'string')
      canonical.push(body.paymentMethodId)
   return createHash(SHA256).update(JSON.stringify(canonical)).digest(HEX)
}

function replayOrder(
   existingOrder: { requestHash: string | null },
   requestHash: string
): NextResponse {
   // Legacy rows without a fingerprint cannot be safely verified.
   if (existingOrder.requestHash !== requestHash)
      return NextResponse.json(
         { message: IDEMPOTENCY_KEY_CONFLICT },
         { status: 409 }
      )
   return NextResponse.json(existingOrder, { status: 200 })
}

/**
 * A cancelled/denied, unpaid order holds no reservation — replaying it traps
 * checkout forever, because the client keeps the same key for identical
 * choices and every retry returns the dead order (which then refuses
 * payment). Such a key is freed for a fresh order instead. A paid order is
 * never dead, whatever its status says.
 */
function isDeadReplay(order: { status: string; isPaid: boolean }) {
   return (
      !order.isPaid &&
      (DEAD_ORDER_STATUSES as readonly string[]).includes(order.status)
   )
}

/**
 * Free a dead order's idempotency key for a fresh order, or answer why not.
 * Identical choices (or a legacy row with no fingerprint to contradict) may
 * start fresh; different choices under a recycled key are still a conflict.
 * The dead row's key is tombstoned by CAS on its dead state so the unique
 * index admits the fresh order while history keeps a traceable key. Losing
 * the CAS means a concurrent retry already freed/claimed the key: answer
 * with whatever now holds it, or fall through (`null`) and let the unique
 * index arbitrate creation.
 */
async function freeDeadReplayKey(
   existingOrder: { id: string; requestHash: string | null },
   userId: string,
   idempotencyKey: string,
   fingerprint: string
): Promise<NextResponse | null> {
   if (
      existingOrder.requestHash !== null &&
      existingOrder.requestHash !== fingerprint
   ) {
      return NextResponse.json(
         { message: IDEMPOTENCY_KEY_CONFLICT },
         { status: 409 }
      )
   }
   const freed = await prisma.order.updateMany({
      where: {
         id: existingOrder.id,
         userId,
         idempotencyKey,
         status: { in: [...DEAD_ORDER_STATUSES] },
         isPaid: false,
      },
      data: {
         idempotencyKey: `${idempotencyKey}:dead:${existingOrder.id}`,
      },
   })
   if (freed.count === 1) return null
   const current = await findOrderByIdempotencyKey(userId, idempotencyKey)
   return current && !isDeadReplay(current)
      ? replayOrder(current, fingerprint)
      : null
}

/** Replay a live keyed order; free a dead one's key for a fresh order. */
async function resolveExistingOrder(
   existingOrder: {
      id: string
      status: string
      isPaid: boolean
      requestHash: string | null
   },
   userId: string,
   idempotencyKey: string,
   fingerprint: string
): Promise<NextResponse | null> {
   if (!isDeadReplay(existingOrder))
      return replayOrder(existingOrder, fingerprint)
   return freeDeadReplayKey(existingOrder, userId, idempotencyKey, fingerprint)
}

/** The idempotency key + choice fingerprint, or the 400 that rejects them. */
function parseCheckoutKey(
   body: OrderBody
): { idempotencyKey: string; fingerprint: string } | NextResponse {
   const idempotencyKey = parseIdempotencyKey(body)
   if (!idempotencyKey) return invalidOrderRequest()
   const fingerprint = checkoutRequestHash(body)
   if (!fingerprint) {
      return new NextResponse(A_VALID_SHIPPING_ADDRESS_IS_REQUIRED, {
         status: 400,
      })
   }
   return { idempotencyKey, fingerprint }
}

/**
 * A concurrent request may win the unique-key race after both requests
 * passed the initial lookup. The losing transaction rolls back all
 * inventory/coupon changes; return the winner's committed order.
 */
async function checkoutErrorResponse(
   error: unknown,
   userId: string | null,
   idempotencyKey: string | null,
   fingerprint: string | null
): Promise<NextResponse> {
   const raced =
      userId && idempotencyKey && fingerprint && isUniqueViolation(error)
         ? await findOrderByIdempotencyKey(userId, idempotencyKey)
         : null
   if (raced && fingerprint) return replayOrder(raced, fingerprint)
   return orderErrorResponse(error)
}

async function POSTImpl(req: Request) {
   let requestUserId: string | null = null
   let requestKey: string | null = null
   let requestHash: string | null = null
   try {
      const userId = req.headers.get(X_USER_ID)
      requestUserId = userId
      if (!userId) return new NextResponse(UNAUTHORIZED, { status: 401 })

      const verdict = await consume(
         limitKey(ORDERS_POST_3, clientIp(req), userId),
         CHECKOUT_POLICY
      )
      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const body = await readOrderBody(req)
      if (!body) return invalidOrderRequest()

      const parsedKey = parseCheckoutKey(body)
      if (parsedKey instanceof NextResponse) return parsedKey
      const { idempotencyKey, fingerprint } = parsedKey
      requestKey = idempotencyKey
      requestHash = fingerprint

      // A retry must match the original choices before we touch mutable cart,
      // address, coupon or inventory state. Rate limiting and ban checks still
      // run first, even for retries.
      const existingOrder = await findOrderByIdempotencyKey(
         userId,
         idempotencyKey
      )
      if (existingOrder) {
         const blocked = await resolveExistingOrder(
            existingOrder,
            userId,
            idempotencyKey,
            fingerprint
         )
         if (blocked) return blocked
      }

      const checkout = await loadCheckoutRequest(userId, body)
      if (checkout instanceof NextResponse) return checkout

      const order = await prisma.$transaction((tx) =>
         createOrderInTransaction(tx, {
            userId,
            idempotencyKey,
            requestHash: fingerprint,
            ...checkout,
            now: new Date(),
         })
      )

      /* Gateway orders keep the cart until payment is verified; a COD
         order already cleared its bought lines in the transaction. */
      return NextResponse.json(order, { status: 201 })
   } catch (error) {
      return await checkoutErrorResponse(
         error,
         requestUserId,
         requestKey,
         requestHash
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
