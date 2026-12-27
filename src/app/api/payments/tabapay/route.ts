import { Prisma } from '@/generated/prisma/client'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { isTomanAmount, tomanToRial } from '@/lib/money'
import {
   DEFAULT_PENDING_ORDER_EXPIRY_MINUTES,
   PENDING_PAYMENT_REF_PREFIX,
   releasePendingOrder,
} from '@/lib/payments/order-lifecycle'
import {
   isTabapayAmountValid,
   validateTabapayConfiguration,
} from '@/lib/payments/tabapay'
import prisma from '@/lib/prisma'
import {
   type PaymentAdapter,
   resolvePaymentAdapter,
} from '@/lib/providers/payment'
import {
   CHECKOUT_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { rejectBannedUser } from '@/lib/user-guard'
import { NextResponse } from 'next/server'

const PENDING_PAYMENT = 'PendingPayment' as const
const NOT_PAYABLE = 'not-payable' as const
const EXPIRED = 'expired' as const
const PROCESSING = 'Processing' as const
const PENDING = 'pending:' as const
const EXISTING_URL = 'existing-url' as const
const INITIALIZING = 'initializing' as const
const AMOUNT_INVALID = 'amount-invalid' as const
const NOT_CONFIGURED = 'not-configured' as const
const DISABLED = 'disabled' as const
const CREATED = 'created' as const
const ORDER_NOT_PAYABLE_2 = 'ORDER_NOT_PAYABLE' as const
const ORDER_EXPIRED_2 = 'ORDER_EXPIRED' as const
const PAYMENT_ALREADY_INITIALIZED_2 = 'PAYMENT_ALREADY_INITIALIZED' as const
const TABAPAY_AMOUNT_OUT_OF_RANGE_2 = 'TABAPAY_AMOUNT_OUT_OF_RANGE' as const
const TABAPAY_NOT_CONFIGURED_2 = 'TABAPAY_NOT_CONFIGURED' as const
const PAYMENT_PROVIDER_DISABLED_2 = 'PAYMENT_PROVIDER_DISABLED' as const
const TABAPAY_CREATE_2 = '[TABAPAY_CREATE]' as const
const TABAPAY_CREATE_REJECTED_2 = 'TABAPAY_CREATE_REJECTED:' as const
const TABAPAY_RELEASE_2 = '[TABAPAY_RELEASE]' as const
const PAYMENT_INITIALIZATION_PENDING_RECONCILIATION_2 =
   'PAYMENT_INITIALIZATION_PENDING_RECONCILIATION' as const
const PAYMENT_INITIALIZATION_FAILED_2 = 'PAYMENT_INITIALIZATION_FAILED' as const
const STATUS_PENDING_RECONCILIA_202 = 202
const STATUS_PENDING_RECONCILIA_502 = 502
const REJECTED = 'rejected' as const
const PAYMENT_NOT_CONFIGURED_2 = 'PAYMENT_NOT_CONFIGURED' as const
const TABAPAY = 'tabapay' as const
const READY = 'ready' as const
const X_USER_ID = 'X-USER-ID' as const
const UNAUTHORIZED_2 = 'UNAUTHORIZED' as const
const TABAPAY_POST = 'tabapay-post' as const
const INVALID_JSON_2 = 'INVALID_JSON' as const
const ORDER_ID_REQUIRED_2 = 'ORDER_ID_REQUIRED' as const
const ORDER_NOT_FOUND_2 = 'ORDER_NOT_FOUND' as const

type OrderWithAddress = Prisma.OrderGetPayload<{ include: { address: true } }>

type Reservation =
   | { kind: 'not-payable' }
   | { kind: 'expired' }
   | { kind: 'existing-url'; paymentUrl: string }
   | { kind: 'initializing' }
   | { kind: 'amount-invalid' }
   | { kind: 'not-configured' }
   | { kind: 'disabled' }
   | {
        kind: 'created'
        paymentId: string
        order: OrderWithAddress
        amountRial: number
     }

type RejectedReservation = Exclude<Reservation, { kind: 'created' }>

/* Check for an existing transaction before validating current gateway
   configuration. A configuration change must never cancel an order that
   already has a usable payment URL or an in-flight initialization. */
function reservePayment(
   orderId: string,
   userId: string,
   providerId: string
): Promise<Reservation> {
   return prisma.$transaction(async (tx): Promise<Reservation> => {
      /* `pg_advisory_xact_lock` returns `void`, which the pg driver adapter
         cannot deserialize — `$executeRaw` needs no result columns. */
      const reservationLockSql = Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${orderId}))`
      await tx.$executeRaw(reservationLockSql)

      const order = await tx.order.findFirst({
         where: { id: orderId, userId },
         include: { address: true },
      })
      if (!order || order.isPaid || order.status !== PENDING_PAYMENT) {
         return { kind: NOT_PAYABLE }
      }

      const existingPayment = await tx.payment.findFirst({
         where: { orderId: order.id, status: PROCESSING },
         select: { id: true, refId: true, paymentUrl: true },
      })
      if (existingPayment) {
         if (
            existingPayment.paymentUrl &&
            !existingPayment.refId.startsWith(PENDING)
         ) {
            return {
               kind: EXISTING_URL,
               paymentUrl: existingPayment.paymentUrl,
            }
         }
         return { kind: INITIALIZING }
      }

      /* A *new* token is never minted for an order past its payment window:
         the expiry sweep may cancel it at any moment, and a working URL for
         a cancelled order captures money with nothing to fulfil. An existing
         token above is still reusable — the sweep verifies those instead of
         releasing them. `createdAt` is always set on a real row; the guard
         only keeps incomplete test fixtures from reading as expired. */
      if (
         order.createdAt &&
         order.createdAt.getTime() <=
            Date.now() - DEFAULT_PENDING_ORDER_EXPIRY_MINUTES * 60_000
      ) {
         return { kind: EXPIRED }
      }

      /* A fractional payable means pre-migration data or a bad write; it must
         never reach the gateway, which only accepts whole Rial. */
      if (!isTomanAmount(order.payable)) return { kind: AMOUNT_INVALID }
      const amountRial = tomanToRial(order.payable)
      if (!isTabapayAmountValid(amountRial)) return { kind: AMOUNT_INVALID }

      /* No configuration check here: it reads settings over a *second*
         connection, and doing that inside an open interactive transaction waits
         on the connection the transaction itself is holding — which is exactly
         the five-second expiry this used to hit. The caller checks the
         configuration once, before opening the transaction. */

      /* The provider row was resolved and checked by `resolvePaymentAdapter`
         before this transaction opened; it is passed in rather than looked up
         again, so a row cannot change under the reservation halfway through. */
      const provider = await tx.paymentProvider.findUnique({
         where: { id: providerId },
         select: { id: true, isActive: true },
      })
      if (!provider) return { kind: NOT_CONFIGURED }
      if (!provider.isActive) return { kind: DISABLED }

      const formatPendingLine137 = `pending:${crypto.randomUUID()}` as const
      const payment = await tx.payment.create({
         data: {
            status: PROCESSING,
            refId: formatPendingLine137,
            payable: order.payable,
            providerId: provider.id,
            userId,
            orderId: order.id,
         },
      })
      return { kind: CREATED, paymentId: payment.id, order, amountRial }
   })
}

/* A reservation that never reached the gateway. Some outcomes release the
   pending order so the customer can retry with a corrected setup. */
async function respondToRejectedReservation(
   reservation: RejectedReservation,
   orderId: string
): Promise<NextResponse> {
   switch (reservation.kind) {
      case NOT_PAYABLE: {
         return NextResponse.json(
            { message: ORDER_NOT_PAYABLE_2 },
            { status: 409 }
         )
      }
      case EXISTING_URL: {
         return NextResponse.json({ paymentUrl: reservation.paymentUrl })
      }
      case INITIALIZING: {
         return NextResponse.json(
            { message: PAYMENT_ALREADY_INITIALIZED_2 },
            { status: 202 }
         )
      }
      case EXPIRED: {
         await releasePendingOrder(orderId, undefined, {
            onlyIfNoGatewayToken: true,
         })
         return NextResponse.json({ message: ORDER_EXPIRED_2 }, { status: 409 })
      }
      case AMOUNT_INVALID: {
         await releasePendingOrder(orderId, undefined, {
            onlyIfNoGatewayToken: true,
         })
         return NextResponse.json(
            { message: TABAPAY_AMOUNT_OUT_OF_RANGE_2 },
            { status: 400 }
         )
      }
      case NOT_CONFIGURED: {
         await releasePendingOrder(orderId, undefined, {
            onlyIfNoGatewayToken: true,
         })
         return NextResponse.json(
            { message: TABAPAY_NOT_CONFIGURED_2 },
            { status: 503 }
         )
      }
      case DISABLED: {
         await releasePendingOrder(orderId, undefined, {
            onlyIfNoGatewayToken: true,
         })
         return NextResponse.json(
            { message: PAYMENT_PROVIDER_DISABLED_2 },
            { status: 503 }
         )
      }
   }
}

/* Once the external create request has started, its outcome may be unknown
   (for example a timeout after the provider created a token). Keep the
   reservation in that case; releasing it could permit an untracked late
   payment against stock that has already been resold. */
async function handleCreateFailure(
   error: unknown,
   orderId: string | undefined,
   paymentId: string | undefined,
   gatewayRequestStarted: boolean
): Promise<NextResponse> {
   console.error(TABAPAY_CREATE_2, error)

   const definitiveCreateRejection =
      error instanceof Error &&
      error.message.startsWith(TABAPAY_CREATE_REJECTED_2)
   if (orderId && (!gatewayRequestStarted || definitiveCreateRejection)) {
      await releasePendingOrder(orderId, paymentId, {
         onlyIfNoGatewayToken: true,
      }).catch((releaseError: unknown) => {
         console.error(TABAPAY_RELEASE_2, releaseError)
      })
   }

   const pendingReconciliation =
      gatewayRequestStarted && !definitiveCreateRejection
   return NextResponse.json(
      {
         message: pendingReconciliation
            ? PAYMENT_INITIALIZATION_PENDING_RECONCILIATION_2
            : PAYMENT_INITIALIZATION_FAILED_2,
      },
      {
         status: pendingReconciliation
            ? STATUS_PENDING_RECONCILIA_202
            : STATUS_PENDING_RECONCILIA_502,
      }
   )
}

/**
 * Decide which adapter serves this shop, and whether it is usable right now.
 *
 * An unusable gateway is answered here rather than inside `POST` for two reasons:
 * it keeps the handler readable, and it puts the one interesting rule — a
 * customer who already has a redirect still gets it, even after the merchant key
 * broke — next to the code that applies it instead of buried in a `catch`.
 */
async function prepareAdapter(
   orderId: string,
   userId: string
): Promise<
   | {
        kind: 'ready'
        resolved: { adapter: PaymentAdapter; providerId: string }
     }
   | { kind: 'rejected'; response: NextResponse }
> {
   /* Which adapter serves this shop is a stored row. `null` means no active
      provider with a registered adapter — a configuration error, not a reason to
      create one (creating by title once produced a second, credential-less
      provider that shadowed the configured one). */
   const resolved = await resolvePaymentAdapter()
   if (!resolved) {
      return {
         kind: REJECTED,
         response: NextResponse.json(
            { message: PAYMENT_NOT_CONFIGURED_2 },
            { status: 503 }
         ),
      }
   }

   /* The gateway's own configuration check still runs for `tabapay`, so a missing
      or unreadable merchant key keeps answering the same code it always did. The
      fake has no credentials to validate. */
   if (resolved.adapter.code !== TABAPAY) return { kind: READY, resolved }

   try {
      await validateTabapayConfiguration()

      return { kind: READY, resolved }
   } catch {
      /* A redirect created before the configuration broke is still good.
         Returning it means a reload does not fail on a fault that only affects
         *new* transactions. */
      const reusable = await prisma.payment.findFirst({
         where: { orderId, userId, isSuccessful: false, status: PROCESSING },
         select: { paymentUrl: true, refId: true },
      })

      if (reusable?.paymentUrl && !reusable.refId.startsWith(PENDING)) {
         return {
            kind: REJECTED,
            response: NextResponse.json({ paymentUrl: reusable.paymentUrl }),
         }
      }

      /* The existing code and message, unchanged: a client already branches on
         `TABAPAY_NOT_CONFIGURED`, and a generic replacement would be a silent API
         break for a fault that has nothing to do with fakes. */
      return {
         kind: REJECTED,
         response: NextResponse.json(
            { message: TABAPAY_NOT_CONFIGURED_2 },
            { status: 503 }
         ),
      }
   }
}

async function POSTImpl(req: Request) {
   let orderId: string | undefined
   let paymentId: string | undefined
   let gatewayRequestStarted = false

   try {
      const userId = req.headers.get(X_USER_ID)
      if (!userId) {
         return NextResponse.json({ message: UNAUTHORIZED_2 }, { status: 401 })
      }

      const verdict = await consume(
         limitKey(TABAPAY_POST, clientIp(req), userId),
         CHECKOUT_POLICY
      )
      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      /* A malformed body is the caller's mistake: it must answer 400, not fall
         through to the gateway-failure path, which reports 502 and hides the
         real cause. */
      let body: unknown
      try {
         body = await req.json()
      } catch {
         return NextResponse.json({ message: INVALID_JSON_2 }, { status: 400 })
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
         return NextResponse.json({ message: INVALID_JSON_2 }, { status: 400 })
      }

      const requestedOrderId = (body as { orderId?: unknown }).orderId
      orderId =
         typeof requestedOrderId === 'string' ? requestedOrderId : undefined
      if (!orderId) {
         return NextResponse.json(
            { message: ORDER_ID_REQUIRED_2 },
            { status: 400 }
         )
      }

      const orderSnapshot = await prisma.order.findFirst({
         where: { id: orderId, userId },
         include: { address: true },
      })
      if (!orderSnapshot) {
         return NextResponse.json(
            { message: ORDER_NOT_FOUND_2 },
            { status: 404 }
         )
      }
      if (orderSnapshot.isPaid || orderSnapshot.status !== PENDING_PAYMENT) {
         return NextResponse.json(
            { message: ORDER_NOT_PAYABLE_2 },
            { status: 409 }
         )
      }

      const prepared = await prepareAdapter(orderId, userId)
      if (prepared.kind !== READY) return prepared.response
      const resolved = prepared.resolved

      const reservation = await reservePayment(
         orderId,
         userId,
         resolved.providerId
      )
      if (reservation.kind !== CREATED) {
         return await respondToRejectedReservation(reservation, orderId)
      }

      paymentId = reservation.paymentId
      gatewayRequestStarted = true
      const result = await resolved.adapter.create({
         amountRial: reservation.amountRial,
         orderNumber: reservation.order.number,
         mobile: reservation.order.address?.phone,
      })

      /* Claim the placeholder row atomically before handing out the URL.
         The expiry sweep (or an admin cancel) may have cancelled the order
         while the gateway create was in flight; an unconditional update
         would then resurrect a working payment URL for a cancelled order.
         Under the same advisory lock the release takes, re-check the order
         is still payable and CAS the payment out of its `pending:` state —
         if either moved, the token is orphaned at the gateway and its URL
         is never returned, so no money can be captured against it. */
      const claimedPaymentId = paymentId
      const claimed = await prisma.$transaction(async (tx) => {
         const claimLockSql = Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${orderId}))`
         await tx.$executeRaw(claimLockSql)
         const currentOrder = await tx.order.findFirst({
            where: { id: orderId, userId },
            select: { status: true, isPaid: true },
         })
         if (
            !currentOrder ||
            currentOrder.isPaid ||
            currentOrder.status !== PENDING_PAYMENT
         ) {
            return false
         }
         const updated = await tx.payment.updateMany({
            where: {
               id: claimedPaymentId,
               orderId,
               status: PROCESSING,
               refId: { startsWith: PENDING_PAYMENT_REF_PREFIX },
            },
            data: { refId: result.token, paymentUrl: result.paymentUrl },
         })
         return updated.count === 1
      })
      if (!claimed) {
         return NextResponse.json(
            { message: ORDER_NOT_PAYABLE_2 },
            { status: 409 }
         )
      }

      return NextResponse.json({ paymentUrl: result.paymentUrl })
   } catch (error) {
      return handleCreateFailure(
         error,
         orderId,
         paymentId,
         gatewayRequestStarted
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
