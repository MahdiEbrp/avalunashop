import { readDefaultCodState } from '@/lib/payments/default-cod'
import prisma from '@/lib/prisma'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { DEFAULT_TAX_RATE } from '@/lib/tax-rate'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { NextResponse } from 'next/server'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_API = 'api' as const
const DEFAULT_VARIANT = 'default' as const
const CONTRACT_DEFAULTTAXLABEL = 'defaultTaxLabel' as const
const CONTRACT_IRT = 'IRT' as const
const CODE_STORE_SETTINGS_GET = '[STORE_SETTINGS_GET]' as const
const CODE_STORE_SETTINGS_READ_FAILED = 'STORE_SETTINGS_READ_FAILED' as const

const apiT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_API,
})

export async function GET() {
   try {
      const [settings, cod] = await Promise.all([
         prisma.storeSetting.findUnique({
            where: { id: DEFAULT_VARIANT },
            select: {
               taxEnabled: true,
               taxRate: true,
               taxLabel: true,
               currency: true,
            },
         }),
         /* Which payment method checkout may offer: پرداخت در محل while no
            gateway is active (unless the admin disabled it), the gateway
            flow once one is, or nothing at all. */
         readDefaultCodState(prisma),
      ])

      return NextResponse.json(
         {
            taxEnabled: settings?.taxEnabled ?? true,
            taxRate: settings?.taxRate ?? DEFAULT_TAX_RATE,
            taxLabel: settings?.taxLabel ?? apiT(CONTRACT_DEFAULTTAXLABEL),
            currency: settings?.currency ?? CONTRACT_IRT,
            paymentMethod: cod.offer,
         },
         {
            headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
         }
      )
   } catch (error) {
      console.error(CODE_STORE_SETTINGS_GET, error)
      return NextResponse.json(
         { message: CODE_STORE_SETTINGS_READ_FAILED },
         { status: 500 }
      )
   }
}
