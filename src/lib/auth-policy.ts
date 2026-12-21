import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'

export const authPolicySelect = {
   loginEnabled: true,
   signupEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   authBlockedMessage: true,
} as const
export const defaultAuthPolicy = {
   loginEnabled: true,
   signupEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   authBlockedMessage: 'ورود یا ثبت‌نام در حال حاضر غیرفعال است',
}
export async function readAuthPolicy() {
   return (
      (await prisma.storeSetting.findUnique({
         where: { id: 'default' },
         select: authPolicySelect,
      })) ?? defaultAuthPolicy
   )
}
/** Applied only to customer OTP endpoints. Admin password login stays independent. */
export async function rejectAuthPolicy(
   method: 'email' | 'phone',
   verified: boolean
) {
   const policy = await readAuthPolicy()
   const allowedMethod =
      method === 'email' ? policy.emailLoginEnabled : policy.phoneLoginEnabled
   if (
      !policy.loginEnabled ||
      !allowedMethod ||
      (!verified && !policy.signupEnabled)
   ) {
      return NextResponse.json(
         { message: policy.authBlockedMessage, code: 'AUTH_DISABLED' },
         { status: 403, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }
   return null
}
