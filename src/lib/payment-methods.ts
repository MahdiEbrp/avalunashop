/**
 * The checkout payment-method offer, mirroring the پس‌کرایه shipping default
 * (`src/lib/shipping.ts`): while no usable payment gateway is active, the
 * shop default is پرداخت در محل (cash on delivery) unless the admin turned
 * it off. Once a gateway is active, only the gateway flow is offered.
 *
 * Pure and client-safe: the checkout page reads the constants, the routes
 * read the predicate. The database half lives in
 * `src/lib/payments/default-cod.ts`.
 */

/** Synthetic checkout option used only while no gateway is active. */
export const DEFAULT_COD_PAYMENT_ID = 'default-cod'
export const DEFAULT_COD_PAYMENT_TITLE = 'پرداخت در محل'
export const DEFAULT_COD_PAYMENT_DESCRIPTION =
   'مبلغ سفارش هنگام تحویل پرداخت می‌شود.'

export type PaymentMethodKind = 'cod' | 'gateway' | 'none'

export interface PaymentMethodOffer {
   kind: PaymentMethodKind
   /** `DEFAULT_COD_PAYMENT_ID` for COD; null for the gateway / no method. */
   id: string | null
   title: string | null
   description: string | null
}

const TABAPAY = 'tabapay' as const
const FAKE = 'fake' as const
const FAKE_MODE = 'Fake' as const
const PRODUCTION = 'production' as const

/**
 * Whether one stored `PaymentProvider` row counts as an active gateway.
 *
 * This is the same usability rule `resolvePaymentAdapter` applies — an
 * active row whose `code` names a registered adapter — with one deliberate
 * difference: a fake row in production does not count (and does not throw).
 * `resolvePaymentAdapter` throws there because settling through it would be
 * a free order; here the question is only "is a real gateway available",
 * and a stray fake row must not suppress پرداخت در محل in production.
 * A code/mode mismatch (fake code in Live mode, live code in Fake mode) is
 * likewise not a usable gateway.
 */
export function isUsableGatewayRow(
   row: { code: string | null; mode: string },
   nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
   if (row.code === TABAPAY) return row.mode !== FAKE_MODE
   if (row.code === FAKE) {
      return row.mode === FAKE_MODE && nodeEnv !== PRODUCTION
   }
   return false
}

export function countUsableGateways(
   rows: { code: string | null; mode: string }[],
   nodeEnv: string | undefined = process.env.NODE_ENV
): number {
   return rows.filter((row) => isUsableGatewayRow(row, nodeEnv)).length
}

/** The one payment method checkout may offer, from the two stored facts. */
export function paymentMethodOffer(input: {
   activeGatewayCount: number
   codEnabled: boolean
}): PaymentMethodOffer {
   if (input.activeGatewayCount > 0) {
      return { kind: 'gateway', id: null, title: null, description: null }
   }
   if (input.codEnabled) {
      return {
         kind: 'cod',
         id: DEFAULT_COD_PAYMENT_ID,
         title: DEFAULT_COD_PAYMENT_TITLE,
         description: DEFAULT_COD_PAYMENT_DESCRIPTION,
      }
   }
   return { kind: 'none', id: null, title: null, description: null }
}

/** Whether an order row was placed as پرداخت در محل. */
export function isCodOrder(order: {
   paymentMethodName?: string | null
}): boolean {
   return order.paymentMethodName === DEFAULT_COD_PAYMENT_TITLE
}
