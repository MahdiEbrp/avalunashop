import prisma from '@/lib/prisma'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { NextResponse } from 'next/server'

const DEFAULT = 'default' as const
const AUTH_DISABLED_2 = 'AUTH_DISABLED' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_auth_policy' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const authPolicySelect = {
   loginEnabled: true,
   signupEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   usernameLoginEnabled: true,
   authBlockedMessage: true,
} as const
export const defaultAuthPolicy = {
   loginEnabled: true,
   signupEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   usernameLoginEnabled: true,
   authBlockedMessage: runtimeT('authBlockedMessageLine17'),
}
export async function readAuthPolicy() {
   return (
      (await prisma.storeSetting.findUnique({
         where: { id: DEFAULT },
         select: authPolicySelect,
      })) ?? defaultAuthPolicy
   )
}
/**
 * Applied only to customer sign-in endpoints (OTP and username + password).
 * Admin password login stays independent. `verified` means "an existing
 * account signing in": it skips the signup switch, which only gates
 * creating a new account.
 */
export async function rejectAuthPolicy(
   method: 'email' | 'phone' | 'username',
   verified: boolean
) {
   const policy = await readAuthPolicy()
   const methodEnabled = {
      email: policy.emailLoginEnabled,
      phone: policy.phoneLoginEnabled,
      username: policy.usernameLoginEnabled,
   }
   const allowedMethod = methodEnabled[method]
   if (
      !policy.loginEnabled ||
      !allowedMethod ||
      (!verified && !policy.signupEnabled)
   ) {
      return NextResponse.json(
         { message: policy.authBlockedMessage, code: AUTH_DISABLED_2 },
         { status: 403, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }
   return null
}
