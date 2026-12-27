import {
   type PaymentMethodOffer,
   countUsableGateways,
   paymentMethodOffer,
} from '@/lib/payment-methods'

/**
 * The stored half of the پرداخت در محل default: the admin toggle on
 * `StoreSetting` plus how many usable gateways are active. Shared by the
 * storefront settings read, the orders route (inside its transaction) and
 * the admin gateways card, so the three can never disagree about which
 * payment method checkout offers.
 *
 * The client is structural so a transaction client can be passed in; the
 * orders route must decide inside the same transaction that reserves stock.
 */
export interface DefaultCodState {
   enabled: boolean
   activeGatewayCount: number
   /** COD is what checkout actually offers right now. */
   inEffect: boolean
   offer: PaymentMethodOffer
}

interface DefaultCodClient {
   storeSetting: {
      findUnique: (args: {
         where: { id: string }
         select: { defaultCodPaymentEnabled: true }
      }) => Promise<{ defaultCodPaymentEnabled: boolean } | null>
   }
   paymentProvider: {
      findMany: (args: {
         where: { isActive: true; code: { not: null } }
         select: { code: true; mode: true }
      }) => Promise<{ code: string | null; mode: string }[]>
   }
}

export async function readDefaultCodState(
   client: DefaultCodClient,
   nodeEnv: string | undefined = process.env.NODE_ENV
): Promise<DefaultCodState> {
   const [store, providers] = await Promise.all([
      client.storeSetting.findUnique({
         where: { id: 'default' },
         select: { defaultCodPaymentEnabled: true },
      }),
      client.paymentProvider.findMany({
         where: { isActive: true, code: { not: null } },
         select: { code: true, mode: true },
      }),
   ])
   const enabled = store?.defaultCodPaymentEnabled ?? true
   const activeGatewayCount = countUsableGateways(providers, nodeEnv)
   const offer = paymentMethodOffer({ activeGatewayCount, codEnabled: enabled })
   return {
      enabled,
      activeGatewayCount,
      inEffect: offer.kind === 'cod',
      offer,
   }
}
