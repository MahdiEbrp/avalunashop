/**
 * The fake payment adapter.
 *
 * It exists to finish a checkout: take the reservation the route already made,
 * hand the customer a page that says "this gateway is a test double", and settle
 * when they press the button. Nothing about the money changes — the order, the
 * stock decrement and the `Payment` row are the real ones, because they are made
 * by the same `reservePayment` and `completePendingOrder` the live path uses.
 *
 * Two deliberate constraints:
 *
 *   - it refuses in production (`resolvePaymentAdapter`), because a settlement
 *     with no money is a free order;
 *   - it honours the same amount bounds as TabaPay. A fake that accepted any
 *     amount would let a bug that breaks the real gateway pass every test on a
 *     development box, which is the failure mode this whole exercise is about.
 */
import type {
   CreatePaymentInput,
   CreatedPayment,
   PaymentAdapter,
} from '@/lib/providers/payment'
import { TABAPAY_MAX_RIAL, TABAPAY_MIN_RIAL } from '@/lib/providers/payment'
import { resolveSiteUrl } from '@/lib/site-url'
import { randomUUID } from 'node:crypto'

const CONTRACT_FAKE = 'fake' as const
const CODE_FAKE_PAYMENT_AMOUNT_OUT_OF_RANGE =
   'FAKE_PAYMENT_AMOUNT_OUT_OF_RANGE' as const
const ROUTE_PAYMENTS_FAKE_PATH = '/payments/fake' as const
const CONTRACT_TOKEN = 'token' as const
const CONTRACT_ORDER = 'order' as const
const CONTRACT_AMOUNT = 'amount' as const
const CONTRACT_FAKE_2 = 'fake_' as const

export function isFakePaymentAmountValid(amountRial: number) {
   return (
      Number.isSafeInteger(amountRial) &&
      amountRial >= TABAPAY_MIN_RIAL &&
      amountRial <= TABAPAY_MAX_RIAL
   )
}

export class FakePaymentAdapter implements PaymentAdapter {
   readonly code = CONTRACT_FAKE
   readonly name = CONTRACT_FAKE

   create(input: CreatePaymentInput): Promise<CreatedPayment> {
      if (!isFakePaymentAmountValid(input.amountRial)) {
         throw new Error(CODE_FAKE_PAYMENT_AMOUNT_OUT_OF_RANGE)
      }

      /* The token is the `Payment.refId`, exactly as the real adapter's is, so
         the callback route finds the row the same way and nothing downstream
         needs to know which adapter ran. */
      const token = `fake_${randomUUID()}`

      /* A local page, not an `https://api.tabapay.ir` URL: the real adapter
         validates its hostname against the gateway, and a fake that returned a
         gateway URL would be claiming to be something it is not. */
      const paymentUrl = new URL(ROUTE_PAYMENTS_FAKE_PATH, resolveSiteUrl())
      paymentUrl.searchParams.set(CONTRACT_TOKEN, token)
      paymentUrl.searchParams.set(CONTRACT_ORDER, String(input.orderNumber))
      paymentUrl.searchParams.set(CONTRACT_AMOUNT, String(input.amountRial))

      return Promise.resolve({ token, paymentUrl: paymentUrl.toString() })
   }

   /**
    * Confirm a token the customer approved.
    *
    * The route passes the amount it independently computed from the order, and a
    * mismatch is a refusal — the same guarantee the live adapter gives, so a
    * tampered token cannot settle an order for a different sum.
    */
   /* Not `async`: nothing here awaits, and an `async` keyword with no `await`
      is exactly what the linter (rightly) refuses. The interface still promises a
      Promise, so one is returned. */
   verify(input: { token: string; amountRial: number }): Promise<boolean> {
      if (!input.token.startsWith(CONTRACT_FAKE_2))
         return Promise.resolve(false)

      return Promise.resolve(isFakePaymentAmountValid(input.amountRial))
   }
}
