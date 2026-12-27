import { POST as emailTry } from '@/app/api/auth/otp/email/try/route'
import { POST as emailVerify } from '@/app/api/auth/otp/email/verify/route'
import { POST as phoneTry } from '@/app/api/auth/otp/phone/try/route'
import { POST as phoneVerify } from '@/app/api/auth/otp/phone/verify/route'
import { GET as publicPolicy } from '@/app/api/auth/policy/route'
import { defaultAuthPolicy, rejectAuthPolicy } from '@/lib/auth-policy'
import { NextRequest } from 'next/server'

import { bodyOf, prismaMock } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)
const request = (body: unknown) =>
   new NextRequest('http://localhost/api/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
   })
it('defaults only when the singleton is absent and publishes no secrets', async () => {
   expect(await bodyOf(await publicPolicy())).toEqual(defaultAuthPolicy)
   expect(await cacheHeader(publicPolicy())).toBe('no-store')
})
it.each(['email', 'phone'] as const)(
   'enforces login and method switches for %s',
   async (method) => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         ...defaultAuthPolicy,
         loginEnabled: false,
      })
      expect(await optionalStatus(rejectAuthPolicy(method, true))).toBe(403)
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         ...defaultAuthPolicy,
         [method === 'email' ? 'emailLoginEnabled' : 'phoneLoginEnabled']:
            false,
      })
      expect(await optionalStatus(rejectAuthPolicy(method, true))).toBe(403)
   }
)
it('gates the username door on its own switch and on signup only for new accounts', async () => {
   prismaMock.storeSetting.findUnique.mockResolvedValue({
      ...defaultAuthPolicy,
      usernameLoginEnabled: false,
   })
   expect(await optionalStatus(rejectAuthPolicy('username', true))).toBe(403)
   expect(await optionalStatus(rejectAuthPolicy('username', false))).toBe(403)

   prismaMock.storeSetting.findUnique.mockResolvedValue({
      ...defaultAuthPolicy,
      signupEnabled: false,
   })
   /* Existing customer signing in: signup switch does not apply. */
   expect(await rejectAuthPolicy('username', true)).toBeNull()
   expect(await optionalStatus(rejectAuthPolicy('username', false))).toBe(403)
   expect(defaultAuthPolicy.usernameLoginEnabled).toBe(true)
})
it('distinguishes an unverified OTP placeholder from a returning verified account', async () => {
   prismaMock.storeSetting.findUnique.mockResolvedValue({
      ...defaultAuthPolicy,
      signupEnabled: false,
   })
   expect(await optionalStatus(rejectAuthPolicy('email', false))).toBe(403)
   expect(await rejectAuthPolicy('email', true)).toBeNull()
})
it.each([
   ['email try', emailTry, { email: 'blocked@example.test' }],
   ['phone try', phoneTry, { phone: '09123456789' }],
   [
      'email verify',
      emailVerify,
      { email: 'blocked@example.test', OTP: '123456' },
   ],
   ['phone verify', phoneVerify, { phone: '09123456789', OTP: '123456' }],
] as const)(
   'blocks %s at API boundary before creating users or starting a session',
   async (_name, handler, body) => {
      prismaMock.storeSetting.findUnique.mockResolvedValue({
         ...defaultAuthPolicy,
         loginEnabled: false,
         authBlockedMessage: 'توقف موقت',
      })
      const response = await handler(request(body))
      expect(response.status).toBe(403)
      expect(await response.json()).toEqual({
         code: 'AUTH_DISABLED',
         message: 'توقف موقت',
      })
      expect(prismaMock.user.upsert).not.toHaveBeenCalled()
      expect(response.headers.get('set-cookie')).toBeNull()
   }
)

async function cacheHeader(response: Promise<Response>) {
   const resolved = await response
   return resolved.headers.get('cache-control')
}

async function optionalStatus(pending: Promise<Response | null>) {
   const response = await pending
   return response?.status
}
