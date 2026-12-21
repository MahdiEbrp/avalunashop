/**
 * SMS delivery, behind the provider seam.
 *
 * `sendTransactionalSMS` keeps its exact signature, because two call sites (the
 * OTP route and the order-paid notification) depend on it and neither should
 * have to know which adapter is live. What changed is that it is now a
 * dispatch: it reads the stored mode and hands off to `LiveSmsProvider`
 * (sms.ir, unchanged) or `FakeSmsProvider` (records the message).
 *
 * Errors propagate unchanged from either adapter. `deliverNotification` already
 * decides whether a failure is retryable, and swallowing here would hide a real
 * outage behind a fake that always answers.
 */
import prisma from '@/lib/prisma'
import { type ProviderMode, isFakeAllowed } from '@/lib/providers/mode'
import {
   FakeSmsProvider,
   LiveSmsProvider,
   type SmsProvider,
   type TransactionalSmsInput,
} from '@/lib/providers/sms'

const CONTRACT_LIVE = 'Live' as const
const DEFAULT_VARIANT = 'default' as const
const CONTRACT_SMS = 'sms' as const
const CONTRACT_FAKE = 'Fake' as const

export type { SmsMessage, TransactionalSmsInput } from '@/lib/providers/sms'
export { readCapturedSms } from '@/lib/providers/sms'

/**
 * Which adapter `sendTransactionalSMS` must use.
 *
 * A missing row means an install that never touched notifications, and that
 * must behave exactly as it did before this seam existed: sms.ir.
 */
export async function resolveSmsProvider(
   nodeEnv: string | undefined = process.env.NODE_ENV
): Promise<SmsProvider> {
   let mode: ProviderMode = CONTRACT_LIVE

   try {
      const row = await prisma.smsSetting.findUnique({
         where: { id: DEFAULT_VARIANT },
         select: { mode: true },
      })
      mode = row?.mode ?? CONTRACT_LIVE
   } catch {
      /* A database that cannot be read must not silently switch channel; the
        live adapter will raise its own configuration error, which is the
        truthful outcome. */
   }

   isFakeAllowed(CONTRACT_SMS, mode, nodeEnv)

   return mode === CONTRACT_FAKE ? new FakeSmsProvider() : new LiveSmsProvider()
}

/** Send one transactional SMS through the resolved provider. */
export async function sendTransactionalSMS(input: TransactionalSmsInput) {
   const provider = await resolveSmsProvider()

   return provider.send(input)
}
