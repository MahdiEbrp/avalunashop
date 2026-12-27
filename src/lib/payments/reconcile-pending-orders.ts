import { Prisma } from '@/generated/prisma/client'
import { isTomanAmount, tomanToRial } from '@/lib/money'
import { isCodOrder } from '@/lib/payment-methods'
import {
   DEFAULT_PENDING_ORDER_EXPIRY_MINUTES,
   completePendingOrder,
   releasePendingOrder,
} from '@/lib/payments/order-lifecycle'
import { sendPaidOrderNotification } from '@/lib/payments/paid-notification'
import { verifyTabapayPayment } from '@/lib/payments/tabapay'
import prisma from '@/lib/prisma'

const INVALID_RECONCILE_OPTIONS_2 = 'INVALID_RECONCILE_OPTIONS' as const
const MANUAL = 'manual' as const
const RELEASED = 'released' as const
const PAID = 'paid' as const
const COMPLETED = 'completed' as const
const RECONCILE_VERIFY_2 = '[RECONCILE_VERIFY]' as const
const DEFAULT_PENDING_ORDER_EXP_60000 = 60_000
const PENDING_PAYMENT = 'PendingPayment' as const
const PAID_2 = 'Paid' as const
const SORT_ASCENDING = 'asc' as const
const PROCESSING = 'Processing' as const
const PENDING = 'pending:' as const

export { DEFAULT_PENDING_ORDER_EXPIRY_MINUTES } from '@/lib/payments/order-lifecycle'
export const MIN_PENDING_ORDER_EXPIRY_MINUTES = 5
export const MAX_PENDING_ORDER_EXPIRY_MINUTES = 1440
export const DEFAULT_RECONCILE_BATCH_SIZE = 50
export const MAX_RECONCILE_BATCH_SIZE = 100

/**
 * An order whose payment reached the gateway is never released on a timer. Once
 * it is older than this it is *verified* against the provider instead, which
 * turns a silent stock reservation into either a completed sale or a real
 * cancellation.
 */
export const DEFAULT_PROVIDER_VERIFICATION_AGE_MINUTES = 60

/**
 * How many provider-verification attempts one order gets before the sweep
 * stops calling the gateway for it. Every attempt is an outbound request, and
 * an order the provider keeps answering ambiguously must not be retried hourly
 * forever; after the cap it is reported for manual reconciliation only.
 */
export const MAX_PROVIDER_VERIFICATION_ATTEMPTS = 3

export interface ReconcilePendingOrdersOptions {
   now?: Date
   expiryMinutes?: number
   limit?: number
}

function clampInteger(
   value: number | undefined,
   fallback: number,
   min: number,
   max: number
): number {
   if (value === undefined) return fallback
   if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(INVALID_RECONCILE_OPTIONS_2)
   }
   return value
}

type Outcome = 'released' | 'completed' | 'paid' | 'manual'

async function verifyOrderWithProvider(input: {
   orderId: string
   token: string
   amountToman: number
   paymentId: string
}): Promise<Outcome> {
   /* Rial is what the gateway was charged; the stored order amount is Toman.
      An unrepresentable amount cannot be compared with what the provider
      reports, so it is treated exactly like any other ambiguous outcome. */
   if (!isTomanAmount(input.amountToman)) return MANUAL
   const amountRial = tomanToRial(input.amountToman)

   try {
      const paid = await verifyTabapayPayment({
         token: input.token,
         amountRial,
      })

      if (!paid) {
         const released = await releasePendingOrder(
            input.orderId,
            input.paymentId
         )
         return released ? RELEASED : MANUAL
      }

      const settled = await completePendingOrder(input.orderId, input.paymentId)
      if (!settled) {
         /* Another request (the real callback) already settled it; it is also
            the one that notified the customer. */
         return PAID
      }

      /* Exactly one request moves the order out of `PendingPayment`, so this is
         the one and only confirmation the customer gets. */
      await sendPaidOrderNotification(input.orderId)
      return COMPLETED
   } catch (error) {
      /* Transport failure, mismatch or an "error" status: never a failure. */
      console.error(RECONCILE_VERIFY_2, error)
      return MANUAL
   }
}

/**
 * An advisory lock key for one sweep.
 *
 * Two schedulers (GitHub Actions and a Vercel cron) may fire at the same
 * minute. Every order transition is already a compare-and-set, so a double run
 * cannot double-release stock — but it *can* verify the same order with the
 * provider twice, and the second verification of an already-settled payment is
 * an ambiguity nobody wants in the audit log. The lock simply makes the second
 * run a no-op.
 */
const RECONCILE_LOCK_KEY = 'avalunashop:reconcile-pending-orders'

/* The lock transaction stays open for the whole sweep (below), and a sweep
   verifies provider tokens sequentially at up to the gateway timeout each,
   so the interactive-transaction budget is sized for the batch, not for a
   single query. */
const RECONCILE_LOCK_MAX_WAIT_MS = 10_000
const RECONCILE_LOCK_TIMEOUT_MS = 20 * 60_000

export interface ReconcilePendingOrdersResult {
   cutoffIso: string
   scannedCount: number
   releasedOrderIds: string[]
   skippedPaidOrderIds: string[]
   /** Verified as paid with the provider and completed by this run. */
   completedOrderIds: string[]
   /**
    * Orders whose outcome the provider left ambiguous (unreachable, malformed,
    * mismatched token/amount) or that exhausted their verification attempts.
    * They stay reserved on purpose; a human decides.
    */
   manualReconciliationOrderIds: string[]
   /** `true` when another sweep held the lock and this call did nothing. */
   skippedForConcurrentRun?: boolean
}

/**
 * Settles the `PendingPayment` orders of a shop.
 *
 * Two passes, because the two failure modes are different:
 *
 * 1. **Abandoned before the gateway** (no payment row, only failed rows, or a
 *    stale local `pending:` marker): the reservation is simply released.
 * 2. **Abandoned after the gateway issued a token**: the customer never came
 *    back, but the gateway may have charged them, so a timer must never free
 *    that stock. Older than `DEFAULT_PROVIDER_VERIFICATION_AGE_MINUTES`, the
 *    order is verified against the provider: `true` completes it, a definitive
 *    `false` releases it, anything else stays reserved and is reported.
 *
 * Pass 2 is why this function no longer starves: the two kinds of order are
 * selected by separate queries, so a backlog of token-holding orders can never
 * fill the batch and hide newer ones (previously one `orderBy createdAt asc,
 * take 50` returned the same fifty rows forever).
 */
export async function reconcilePendingOrders(
   options: ReconcilePendingOrdersOptions = {}
): Promise<ReconcilePendingOrdersResult> {
   /* `pg_try_advisory_xact_lock`, held by a transaction that stays open for
      the whole sweep and releases the lock when it commits or rolls back.

      The previous shape took the *session*-scoped `pg_try_advisory_lock`
      inside a transaction that committed immediately, on the theory that
      the lock was "released with the transaction". Session locks are not:
      the pooled connection went back to the pool still holding it, no
      `pg_advisory_unlock` existed anywhere, and every later sweep on a
      different connection reported `skippedForConcurrentRun` and did
      nothing — stock and coupons stopped being released for good.

      The sweep's own work deliberately does not run on this transaction:
      its queries and compare-and-set transitions use other pooled
      connections, and provider verification is an HTTP call no transaction
      should span. This transaction exists only to hold the lock, which is
      also why it is safe under transaction-mode pooling, where a session
      lock would not survive being returned to the pooler at all. If the
      timeout below is ever hit, the lock releases early and the CAS
      transitions still prevent a double release — degraded, never stuck. */
   return prisma.$transaction(
      async (tx) => {
         const reconcileLockSql = Prisma.sql`
            SELECT pg_try_advisory_xact_lock(hashtext(${RECONCILE_LOCK_KEY})) AS locked
         `
         const [row] =
            await tx.$queryRaw<{ locked: boolean }[]>(reconcileLockSql)
         /* `pg_try_advisory_xact_lock` answers a real boolean. Losing the
            race is not an error: the other run is doing exactly this work. */
         if (row?.locked !== true) {
            return {
               cutoffIso: new Date(
                  (options.now ?? new Date()).getTime() -
                     DEFAULT_PENDING_ORDER_EXPIRY_MINUTES *
                        DEFAULT_PENDING_ORDER_EXP_60000
               ).toISOString(),
               scannedCount: 0,
               releasedOrderIds: [],
               skippedPaidOrderIds: [],
               completedOrderIds: [],
               manualReconciliationOrderIds: [],
               skippedForConcurrentRun: true,
            }
         }

         return runSweep(options)
      },
      {
         maxWait: RECONCILE_LOCK_MAX_WAIT_MS,
         timeout: RECONCILE_LOCK_TIMEOUT_MS,
      }
   )
}

interface SweepOrder {
   isPaid: boolean
   paymentMethodName?: string | null
   payments: { status: string; isSuccessful: boolean; refId: string }[]
}

/**
 * What pass 1 may do with one order. پرداخت در محل is confirmed at
 * placement (Processing), so it should never be selected here; if one ever
 * lands in PendingPayment by hand, its stock stays reserved — delivery,
 * not a timer, settles it. A real token in flight belongs to pass 2.
 */
function abandonedVerdict(order: SweepOrder): 'paid' | 'release' | 'skip' {
   if (isCodOrder(order)) return 'skip'
   const hasPaidEvidence =
      order.isPaid ||
      order.payments.some(
         (payment) => payment.isSuccessful || payment.status === PAID_2
      )
   if (hasPaidEvidence) return 'paid'
   const tokenInFlight = order.payments.some(
      (payment) =>
         payment.status === PROCESSING && !payment.refId.startsWith(PENDING)
   )
   return tokenInFlight ? 'skip' : 'release'
}

/** One sweep, under the advisory lock `reconcilePendingOrders` holds. */
async function runSweep(
   options: ReconcilePendingOrdersOptions
): Promise<ReconcilePendingOrdersResult> {
   const expiryMinutes = clampInteger(
      options.expiryMinutes,
      DEFAULT_PENDING_ORDER_EXPIRY_MINUTES,
      MIN_PENDING_ORDER_EXPIRY_MINUTES,
      MAX_PENDING_ORDER_EXPIRY_MINUTES
   )
   const limit = clampInteger(
      options.limit,
      DEFAULT_RECONCILE_BATCH_SIZE,
      1,
      MAX_RECONCILE_BATCH_SIZE
   )
   const now = options.now ?? new Date()
   const cutoff = new Date(
      now.getTime() - expiryMinutes * DEFAULT_PENDING_ORDER_EXP_60000
   )
   const verificationCutoff = new Date(
      now.getTime() -
         DEFAULT_PROVIDER_VERIFICATION_AGE_MINUTES *
            DEFAULT_PENDING_ORDER_EXP_60000
   )

   /* The fields both passes classify on. `amount` is the order's payable, and
      `updatedAt` is the clock for provider-verification attempts on an order
      that has no payment row left in `Processing`. */
   const pendingOrderSelect = {
      id: true,
      isPaid: true,
      paymentMethodName: true,
      payable: true,
      updatedAt: true,
      payments: {
         select: {
            id: true,
            status: true,
            isSuccessful: true,
            refId: true,
         },
      },
   } as const

   interface PendingOrder {
      id: string
      isPaid: boolean
      paymentMethodName?: string | null
      payable: number
      updatedAt: Date
      payments: {
         id: string
         status: string
         isSuccessful: boolean
         refId: string
      }[]
   }

   const [abandonedOrders, tokenOrders]: [PendingOrder[], PendingOrder[]] =
      await Promise.all([
         /* Pass 1: nothing at the gateway, or only a local initialization marker.
         The `none`/`every` filters run in the database so the batch is spent on
         orders that can actually be released. */
         prisma.order.findMany({
            where: {
               status: PENDING_PAYMENT,
               createdAt: { lte: cutoff },
               payments: {
                  none: { OR: [{ isSuccessful: true }, { status: PAID_2 }] },
               },
            },
            orderBy: { createdAt: SORT_ASCENDING },
            take: limit,
            select: pendingOrderSelect,
         }),
         /* Pass 2: a real provider token. Oldest first, so a fixed backlog drains
         instead of pinning the window. */
         prisma.order.findMany({
            where: {
               status: PENDING_PAYMENT,
               createdAt: { lte: verificationCutoff },
               payments: {
                  some: {
                     status: PROCESSING,
                     NOT: { refId: { startsWith: PENDING } },
                  },
               },
            },
            orderBy: { createdAt: SORT_ASCENDING },
            take: limit,
            select: pendingOrderSelect,
         }),
      ])

   const releasedOrderIds: string[] = []
   const skippedPaidOrderIds: string[] = []
   const completedOrderIds: string[] = []
   const manualReconciliationOrderIds: string[] = []

   async function release(order: PendingOrder) {
      const staleLocalPayment = order.payments.find(
         (payment) =>
            payment.status === PROCESSING && payment.refId.startsWith(PENDING)
      )
      /* Guarded: pass 1 only ever releases orders with no gateway token.
         If initiation stored one after this sweep read the order, the
         release must back off instead of cancelling under a live payment
         URL (pass 2 will verify that token instead). */
      const released = await releasePendingOrder(
         order.id,
         staleLocalPayment?.id,
         { onlyIfNoGatewayToken: true }
      )
      if (released) releasedOrderIds.push(order.id)
   }

   for (const order of abandonedOrders) {
      const verdict = abandonedVerdict(order)
      if (verdict === 'paid') skippedPaidOrderIds.push(order.id)
      else if (verdict === 'release') await release(order)
   }

   for (const order of tokenOrders) {
      if (isCodOrder(order)) continue
      const payment = order.payments.find(
         (candidate) =>
            candidate.status === PROCESSING &&
            !candidate.refId.startsWith(PENDING)
      )
      if (!payment) continue

      const attemptsIntervalMs =
         DEFAULT_PROVIDER_VERIFICATION_AGE_MINUTES *
         DEFAULT_PENDING_ORDER_EXP_60000
      const elapsedMs = now.getTime() - order.updatedAt.getTime()
      const attempts = Math.floor(elapsedMs / attemptsIntervalMs)

      if (attempts >= MAX_PROVIDER_VERIFICATION_ATTEMPTS) {
         /* The provider has had its chances; stop calling it every 15 minutes
            and hand the order to a human. */
         manualReconciliationOrderIds.push(order.id)
         continue
      }

      const outcome = await verifyOrderWithProvider({
         orderId: order.id,
         paymentId: payment.id,
         token: payment.refId,
         amountToman: order.payable,
      })

      switch (outcome) {
         case RELEASED: {
            releasedOrderIds.push(order.id)
            break
         }
         case COMPLETED: {
            completedOrderIds.push(order.id)
            break
         }
         case PAID: {
            skippedPaidOrderIds.push(order.id)
            break
         }
         default: {
            manualReconciliationOrderIds.push(order.id)
         }
      }
   }

   return {
      cutoffIso: cutoff.toISOString(),
      scannedCount: abandonedOrders.length + tokenOrders.length,
      releasedOrderIds,
      skippedPaidOrderIds,
      completedOrderIds,
      manualReconciliationOrderIds,
   }
}
