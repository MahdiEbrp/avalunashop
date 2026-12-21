import {
   type LimitPolicy,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { type NextRequest, NextResponse } from 'next/server'

const LIMIT_10 = 10
const LIMIT_60000 = 60_000
const LIMIT_60 = 60
const ALL_KEY_LIMIT_KEY_INSTALL = 'all' as const

/**
 * Rate limits for the three install endpoints.
 *
 * The window counts *every* attempt, not only failures, because the expensive
 * work here (an SMTP handshake that can take ten seconds, an Argon2id hash) is
 * the thing being protected. The budgets are large enough for one operator
 * clicking through the wizard with a typo or two and far too small to be worth
 * abusing, and they are per IP so one stuck client cannot lock the wizard out
 * for the person next to it.
 */

export const INSTALL_TEST_EMAIL_POLICY: LimitPolicy = {
   limit: 5,
   windowMs: LIMIT_10 * LIMIT_60000,
}
export const INSTALL_COMPLETE_POLICY: LimitPolicy = {
   limit: 10,
   windowMs: LIMIT_60 * LIMIT_60000,
}

/** Returns a 429 response when the caller is over budget, otherwise `null`. */
export async function installRateLimit(
   req: NextRequest,
   scope: string,
   policy: LimitPolicy
): Promise<NextResponse | null> {
   const formatInstallScope = () => {
      const formatted = `install-${scope}` as const
      return formatted
   }
   const verdict = await consumeAll([
      {
         key: limitKey(
            formatInstallScope(),
            clientIp(req),
            ALL_KEY_LIMIT_KEY_INSTALL
         ),
         policy,
      },
   ])

   return verdict.allowed ? null : tooManyRequests(verdict.retryAfterSeconds)
}
